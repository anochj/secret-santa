import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { contactPreferences, languages } from "../db/schema";
import {
  ANNOUNCEMENT_MAX_LENGTH,
  queueAnnouncement,
} from "../features/announcements/announcements.service";
import { eventAccess } from "../features/events/access";
import {
  eventsForViewer,
  eventView,
} from "../features/events/dashboard.service";
import { startEvent } from "../features/events/events.service";
import {
  addExclusion,
  addOrganizer,
  addParticipant,
  addParticipants,
  archiveEvent,
  createEvent,
  editEventDetails,
  editParticipant,
  removeExclusion,
  removeParticipant,
  type SetupResult,
} from "../features/events/setup.service";
import { runPairing } from "../features/pairing/pairing.service";
import { createPronunciationSync } from "../features/people/pronunciation.service";
import { fromToronto } from "../features/scheduler/toronto-time";
import { type AuthEnv, requireSession } from "../middleware/session-auth";

const eventParam = z.object({ eventId: z.coerce.number().int() });
const participantParam = eventParam.extend({
  participantId: z.coerce.number().int(),
});
const exclusionParam = eventParam.extend({
  exclusionId: z.coerce.number().int(),
});

const person = {
  phone: z.string().max(32),
  name: z.string().max(100).optional(),
  pronunciation: z.string().max(100).nullable().optional(),
  language: z.enum(languages).optional(),
};

/** `YYYY-MM-DD` in Toronto; `null` clears it. */
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();
const text = z.string().max(2000).nullable().optional();

const eventDetails = z.object({
  name: z.string().min(1).max(100).optional(),
  eventDate: day,
  giftDeadline: day,
  location: text,
  budgetDollars: z.number().int().min(0).max(100_000).nullable().optional(),
  theme: text,
  notes: text,
});

function toTorontoDay(value: string, minutes: number): string {
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  return fromToronto(y, m, d, minutes).toISOString();
}

const pairingMessages: Record<string, string> = {
  too_few_participants: "Pairing needs at least 3 people.",
  too_constrained: "Some people have too many exclusions to fit in one loop.",
  no_valid_loop: "No pairing fits these exclusions. Remove some and try again.",
  search_limit:
    "No pairing found quickly. Loosen the exclusions and try again.",
  event_not_found: "Event not found.",
  event_locked: "Pairings are locked once the event has started.",
};

export function dashboardRoutes({ db, integrations }: AppDeps) {
  const app = new Hono<AuthEnv>().use(requireSession(db));
  // Runs after any change to a person; not awaited (decision 0027).
  const syncPronunciations = createPronunciationSync(db, integrations.voice);

  /** 404 for events the viewer doesn't manage, so they can't tell they exist. */
  const access = (
    c: { get: (k: "viewer") => AuthEnv["Variables"]["viewer"] },
    eventId: number,
  ) => eventAccess(c.get("viewer").roles, eventId);

  const reply = <T extends object>(
    c: {
      json: (body: unknown, status?: 200 | 400 | 403 | 404 | 409) => Response;
    },
    result: SetupResult<T>,
  ) =>
    result.ok
      ? c.json(result)
      : c.json({ ok: false, message: result.message }, result.status);

  return app
    .get("/events", (c) => c.json(eventsForViewer(db, c.get("viewer").roles)))
    .post(
      "/events",
      zValidator("json", z.object({ name: z.string().min(1).max(100) })),
      (c) => {
        if (!c.get("viewer").roles.superadmin) {
          return c.json(
            { ok: false, message: "Only the superadmin can create events." },
            403,
          );
        }
        return c.json(createEvent(db, c.req.valid("json").name));
      },
    )
    .get("/events/:eventId", zValidator("param", eventParam), (c) => {
      const { eventId } = c.req.valid("param");
      const view = eventView(db, eventId, access(c, eventId), new Date());
      return view
        ? c.json(view)
        : c.json({ ok: false, message: "Event not found." }, 404);
    })
    .patch(
      "/events/:eventId",
      zValidator("param", eventParam),
      zValidator("json", eventDetails),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const { eventDate, giftDeadline, budgetDollars, ...rest } =
          c.req.valid("json");
        return reply(
          c,
          editEventDetails(db, eventId, {
            ...rest,
            ...(eventDate !== undefined && {
              eventDate: eventDate && toTorontoDay(eventDate, 12 * 60),
            }),
            ...(giftDeadline !== undefined && {
              giftDeadline:
                giftDeadline && toTorontoDay(giftDeadline, 23 * 60 + 59),
            }),
            ...(budgetDollars !== undefined && {
              budgetCents: budgetDollars === null ? null : budgetDollars * 100,
            }),
          }),
        );
      },
    )
    .post(
      "/events/:eventId/organizers",
      zValidator("param", eventParam),
      zValidator("json", z.object(person)),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) !== "superadmin") {
          return c.json(
            { ok: false, message: "Only the superadmin can add organizers." },
            403,
          );
        }
        const result = addOrganizer(db, eventId, c.req.valid("json"));
        if (result.ok) void syncPronunciations();
        return reply(c, result);
      },
    )
    .post(
      "/events/:eventId/participants",
      zValidator("param", eventParam),
      zValidator(
        "json",
        z.object({
          ...person,
          contactPreference: z.enum(contactPreferences).nullable().optional(),
        }),
      ),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const result = addParticipant(db, eventId, c.req.valid("json"));
        if (result.ok) void syncPronunciations();
        return reply(c, result);
      },
    )
    .post(
      "/events/:eventId/participants/bulk",
      zValidator("param", eventParam),
      zValidator("json", z.object({ text: z.string().max(10_000) })),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const result = addParticipants(db, eventId, c.req.valid("json").text);
        if (result.ok) void syncPronunciations();
        return reply(c, result);
      },
    )
    .patch(
      "/events/:eventId/participants/:participantId",
      zValidator("param", participantParam),
      zValidator(
        "json",
        z.object({
          name: z.string().min(1).max(100).optional(),
          phone: z.string().max(32).optional(),
          pronunciation: z.string().max(100).nullable().optional(),
          language: z.enum(languages).optional(),
          contactPreference: z.enum(contactPreferences).nullable().optional(),
        }),
      ),
      (c) => {
        const { eventId, participantId } = c.req.valid("param");
        const editor = access(c, eventId);
        if (editor === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const result = editParticipant(
          db,
          editor,
          eventId,
          participantId,
          c.req.valid("json"),
        );
        if (result.ok) void syncPronunciations();
        return reply(c, result);
      },
    )
    .delete(
      "/events/:eventId/participants/:participantId",
      zValidator("param", participantParam),
      (c) => {
        const { eventId, participantId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        return reply(c, removeParticipant(db, eventId, participantId));
      },
    )
    .post(
      "/events/:eventId/exclusions",
      zValidator("param", eventParam),
      zValidator(
        "json",
        z.object({ aId: z.number().int(), bId: z.number().int() }),
      ),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const { aId, bId } = c.req.valid("json");
        return reply(c, addExclusion(db, eventId, aId, bId));
      },
    )
    .delete(
      "/events/:eventId/exclusions/:exclusionId",
      zValidator("param", exclusionParam),
      (c) => {
        const { eventId, exclusionId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        return reply(c, removeExclusion(db, eventId, exclusionId));
      },
    )
    .post("/events/:eventId/pair", zValidator("param", eventParam), (c) => {
      const { eventId } = c.req.valid("param");
      if (access(c, eventId) === "none") {
        return c.json({ ok: false, message: "Event not found." }, 404);
      }
      const result = runPairing(db, eventId);
      if (result.ok) return c.json({ ok: true, paired: result.paired });
      return c.json(
        {
          ok: false,
          message: pairingMessages[result.error.kind] ?? "Pairing failed.",
        },
        409,
      );
    })
    .post("/events/:eventId/start", zValidator("param", eventParam), (c) => {
      const { eventId } = c.req.valid("param");
      if (access(c, eventId) === "none") {
        return c.json({ ok: false, message: "Event not found." }, 404);
      }
      const result = startEvent(db, eventId, new Date());
      if (result.ok) return c.json(result);
      return c.json(
        { ok: false, message: "Run pairing before starting the event." },
        409,
      );
    })
    .post(
      "/events/:eventId/announcements",
      zValidator("param", eventParam),
      zValidator(
        "json",
        z.object({
          body: z.string().max(ANNOUNCEMENT_MAX_LENGTH),
          /** Null sends to everyone in the event. */
          participantId: z.number().int().nullable(),
        }),
      ),
      (c) => {
        const { eventId } = c.req.valid("param");
        if (access(c, eventId) === "none") {
          return c.json({ ok: false, message: "Event not found." }, 404);
        }
        const result = queueAnnouncement(
          db,
          eventId,
          c.req.valid("json"),
          new Date(),
        );
        return result.ok
          ? c.json(result)
          : c.json({ ok: false, message: result.message }, result.status);
      },
    )
    .post("/events/:eventId/archive", zValidator("param", eventParam), (c) => {
      const { eventId } = c.req.valid("param");
      if (access(c, eventId) === "none") {
        return c.json({ ok: false, message: "Event not found." }, 404);
      }
      return reply(c, archiveEvent(db, eventId));
    });
}
