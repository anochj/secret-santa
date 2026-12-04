import type { Db, Queryable } from "../../db/client";
import type { contactPreferences, languages } from "../../db/schema";
import { findRoles } from "../auth/auth.queries";
import { normalizePhone } from "../auth/phone";
import { clearPairingsForChange } from "../pairing/pairing.service";
import { updatePreferences } from "../participants/participants.queries";
import {
  deleteExclusion,
  deleteParticipantCascade,
  type EventDetails,
  findEvent,
  findParticipantByPerson,
  findParticipantInEvent,
  findPersonByPhone,
  inAnotherLiveEvent,
  insertEvent,
  insertExclusion,
  insertOrganizer,
  insertParticipant,
  insertPerson,
  updateEvent,
  updatePerson,
} from "./events.queries";
import { parseParticipantList } from "./participant-list";

/** Errors carry the sentence the dashboard shows. */
export type SetupError = {
  ok: false;
  status: 400 | 403 | 404 | 409;
  message: string;
};
export type SetupResult<T = object> = ({ ok: true } & T) | SetupError;

const fail = (status: 400 | 403 | 404 | 409, message: string): SetupError => ({
  ok: false,
  status,
  message,
});

export type PersonInput = {
  phone: string;
  name?: string;
  pronunciation?: string | null;
  language?: (typeof languages)[number];
};

export function createEvent(db: Db, name: string): { ok: true; id: number } {
  return { ok: true, id: insertEvent(db, name.trim()) };
}

/** Details can change at any status but archived (decision 0012). */
export function editEventDetails(
  db: Db,
  eventId: number,
  changes: Partial<EventDetails>,
): SetupResult {
  const event = findEvent(db, eventId);
  if (!event) return fail(404, "Event not found.");
  if (event.status === "archived") return fail(409, "This event is archived.");
  updateEvent(db, eventId, changes);
  return { ok: true };
}

export function archiveEvent(db: Db, eventId: number): SetupResult {
  const event = findEvent(db, eventId);
  if (!event) return fail(404, "Event not found.");
  updateEvent(db, eventId, { status: "archived" });
  return { ok: true };
}

/** Superadmin: make someone an organizer, creating the person if needed. */
export function addOrganizer(
  db: Db,
  eventId: number,
  input: PersonInput,
): SetupResult {
  if (!findEvent(db, eventId)) return fail(404, "Event not found.");
  const person = findOrCreatePerson(db, input);
  if (!person.ok) return person;
  insertOrganizer(db, eventId, person.personId);
  return { ok: true };
}

/**
 * Adds someone by phone (decision 0018). A known number is reused as is; a
 * new one needs a name. A number already in another non-archived event is
 * refused without saying which. Only before Start; adding to a paired event
 * clears its pairings.
 */
export function addParticipant(
  db: Db,
  eventId: number,
  input: PersonInput & {
    contactPreference?: (typeof contactPreferences)[number] | null;
  },
): SetupResult<{ participantId: number }> {
  return db.transaction((tx) => {
    const locked = setupLocked(tx, eventId);
    if (locked) return locked;
    return insertOne(tx, eventId, input);
  });
}

/** Thrown inside a transaction to roll back a bulk add. */
class BulkAddError extends Error {
  constructor(readonly result: SetupError) {
    super(result.message);
  }
}

/**
 * Adds a pasted list, one `Name, phone` per line, with the same rules as
 * adding one person. All or nothing: the first line that fails adds nobody
 * and its line number goes back with the reason.
 */
export function addParticipants(
  db: Db,
  eventId: number,
  text: string,
): SetupResult<{ added: number }> {
  const parsed = parseParticipantList(text);
  if (!parsed.ok) return fail(400, parsed.message);
  try {
    return db.transaction((tx) => {
      const locked = setupLocked(tx, eventId);
      if (locked) return locked;
      for (const person of parsed.people) {
        const result = insertOne(tx, eventId, person);
        if (!result.ok) {
          throw new BulkAddError({
            ...result,
            message: `Line ${person.line} (${person.name}): ${result.message} Nobody was added.`,
          });
        }
      }
      return { ok: true, added: parsed.people.length };
    });
  } catch (error) {
    if (error instanceof BulkAddError) return error.result;
    throw error;
  }
}

function insertOne(
  tx: Queryable,
  eventId: number,
  input: PersonInput & {
    contactPreference?: (typeof contactPreferences)[number] | null;
  },
): SetupResult<{ participantId: number }> {
  const person = findOrCreatePerson(tx, input);
  if (!person.ok) return person;
  if (findParticipantByPerson(tx, eventId, person.personId)) {
    return fail(409, "This person is already in this event.");
  }
  if (inAnotherLiveEvent(tx, person.personId, eventId)) {
    return fail(409, "This number is already in another active Secret Santa.");
  }
  clearPairingsForChange(tx, eventId);
  const participantId = insertParticipant(
    tx,
    eventId,
    person.personId,
    input.contactPreference ?? null,
  );
  return { ok: true, participantId };
}

/**
 * Edits a participant's person and contact method. The phone can change
 * after Start too: pairings point at the participant, not the number, so they
 * and the history stay with the person. Only the superadmin can change the
 * number of someone who is superadmin or organizes an event, since the
 * number is their login for every role (decision 0033).
 */
export function editParticipant(
  db: Db,
  editor: "superadmin" | "organizer",
  eventId: number,
  participantId: number,
  changes: {
    name?: string;
    phone?: string;
    pronunciation?: string | null;
    language?: (typeof languages)[number];
    contactPreference?: (typeof contactPreferences)[number] | null;
  },
): SetupResult {
  return db.transaction((tx): SetupResult => {
    const row = findParticipantInEvent(tx, eventId, participantId);
    if (!row) return fail(404, "Participant not found.");
    const { contactPreference, phone: phoneInput, ...person } = changes;
    let phone: string | undefined;
    if (phoneInput !== undefined) {
      phone = normalizePhone(phoneInput);
      if (!phone) return fail(400, "That doesn't look like a phone number.");
      const owner = findPersonByPhone(tx, phone);
      if (owner?.id !== row.personId) {
        if (owner) return fail(409, "Someone else already has this number.");
        if (findEvent(tx, eventId)?.status === "archived") {
          return fail(409, "This event is archived.");
        }
        const roles = findRoles(tx, row.personId);
        const privileged =
          roles.superadmin || roles.organizerEventIds.length > 0;
        if (privileged && editor !== "superadmin") {
          return fail(403, "Only the superadmin can change this number.");
        }
      }
    }
    updatePerson(tx, row.personId, {
      ...person,
      ...(person.name !== undefined ? { name: person.name.trim() } : {}),
      ...(phone !== undefined ? { phone } : {}),
    });
    // Null is a real value here: "let them choose" on the welcome call.
    if (contactPreference !== undefined) {
      updatePreferences(tx, participantId, { contactPreference });
    }
    return { ok: true };
  });
}

/** Before Start only; deletes their wishlist, messages and calls too. */
export function removeParticipant(
  db: Db,
  eventId: number,
  participantId: number,
): SetupResult {
  return db.transaction((tx) => {
    const locked = setupLocked(tx, eventId);
    if (locked) return locked;
    if (!findParticipantInEvent(tx, eventId, participantId)) {
      return fail(404, "Participant not found.");
    }
    clearPairingsForChange(tx, eventId);
    deleteParticipantCascade(tx, eventId, participantId);
    return { ok: true };
  });
}

export function addExclusion(
  db: Db,
  eventId: number,
  aId: number,
  bId: number,
): SetupResult {
  return db.transaction((tx) => {
    const locked = setupLocked(tx, eventId);
    if (locked) return locked;
    if (aId === bId) return fail(400, "Pick two different people.");
    if (
      !findParticipantInEvent(tx, eventId, aId) ||
      !findParticipantInEvent(tx, eventId, bId)
    ) {
      return fail(404, "Participant not found.");
    }
    clearPairingsForChange(tx, eventId);
    insertExclusion(tx, eventId, aId, bId);
    return { ok: true };
  });
}

export function removeExclusion(
  db: Db,
  eventId: number,
  exclusionId: number,
): SetupResult {
  return db.transaction((tx) => {
    const locked = setupLocked(tx, eventId);
    if (locked) return locked;
    clearPairingsForChange(tx, eventId);
    return deleteExclusion(tx, eventId, exclusionId)
      ? { ok: true }
      : fail(404, "Exclusion not found.");
  });
}

/** Participants and exclusions change only before Start (decision 0012). */
function setupLocked(db: Queryable, eventId: number): SetupError | undefined {
  const event = findEvent(db, eventId);
  if (!event) return fail(404, "Event not found.");
  if (event.status === "active") {
    return fail(
      409,
      "This event has started, so participants and exclusions are locked.",
    );
  }
  if (event.status === "archived") return fail(409, "This event is archived.");
  return undefined;
}

function findOrCreatePerson(
  db: Queryable,
  input: PersonInput,
): { ok: true; personId: number } | SetupError {
  const phone = normalizePhone(input.phone);
  if (!phone) return fail(400, "That doesn't look like a phone number.");
  const existing = findPersonByPhone(db, phone);
  if (existing) return { ok: true, personId: existing.id };
  const name = input.name?.trim();
  if (!name) return fail(400, "New number: add their name.");
  return {
    ok: true,
    personId: insertPerson(db, {
      name,
      phone,
      pronunciation: input.pronunciation?.trim() || null,
      language: input.language ?? "en",
    }),
  };
}
