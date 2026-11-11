import { createHash, randomBytes, randomInt } from "node:crypto";
import type { Db } from "../../db/client";
import type { Sms } from "../../integrations";
import {
  consumeCode,
  countCodesSince,
  deleteSessionByHash,
  findLatestCode,
  findPersonByPhone,
  findRoles,
  findSessionByHash,
  hasAnyRole,
  insertLoginCode,
  insertSession,
  type Roles,
  reserveAttempt,
  setCodeHash,
} from "./auth.queries";
import { normalizePhone } from "./phone";

export type LoginLimits = { perHour: number; perDay: number };

const CODE_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * Sends a 6-digit code if the number belongs to someone with a role and is
 * under its send limits (decisions 0007, 0018). The caller always gets the
 * same answer, so the endpoint doesn't reveal who's in the system. The code
 * is hashed at rest and never written to `messages`.
 */
export async function requestLoginCode(
  db: Db,
  deps: { sms: Sms; limits: LoginLimits },
  rawPhone: string,
  now: Date,
): Promise<void> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return;
  const person = findPersonByPhone(db, phone);
  if (!person || !hasAnyRole(findRoles(db, person.id))) return;

  const lastHour = countCodesSince(
    db,
    phone,
    new Date(now.getTime() - HOUR_MS),
  );
  const lastDay = countCodesSince(db, phone, new Date(now.getTime() - DAY_MS));
  if (lastHour >= deps.limits.perHour || lastDay >= deps.limits.perDay) return;

  // The row is reserved before the first await, so simultaneous requests
  // can't all pass the limit check. Hashing then runs off the event loop.
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const id = insertLoginCode(db, {
    phone,
    expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    now,
  });
  setCodeHash(db, id, await Bun.password.hash(code));
  // A request that came in after this one may have finished hashing first.
  // Only the newest code works, so don't text one that's already superseded.
  if (findLatestCode(db, phone)?.id !== id) return;
  await deps.sms.send({
    to: phone,
    body: `Your Secret Santa sign-in code is ${code}. It expires in 5 minutes.`,
  });
}

export type VerifyResult = { ok: true; token: string } | { ok: false };

/**
 * Exchanges a code for a session token. Wrong, expired, reused, superseded
 * and locked codes all fail the same way, and a number whose roles have gone
 * gets no session. Argon2 runs off the event loop; the attempt is taken
 * before it and the code used up after it, each in one SQL statement, so
 * simultaneous guesses can't dodge the lockout or reuse a code.
 */
export async function verifyLoginCode(
  db: Db,
  rawPhone: string,
  code: string,
  now: Date,
): Promise<VerifyResult> {
  const phone = normalizePhone(rawPhone);
  const guess = code.trim();
  const row = phone ? findLatestCode(db, phone) : undefined;
  const usable =
    row !== undefined &&
    /^\d{6}$/.test(guess) &&
    row.expiresAt > now.toISOString() &&
    reserveAttempt(db, row.id, MAX_ATTEMPTS);
  // Always one hash check, against a dummy when there's no usable code, so
  // the time taken doesn't reveal whether a number has a code on file.
  const matches = await Bun.password.verify(
    guess || "-",
    usable ? row.codeHash : await dummyHash(),
  );
  if (!usable || !matches || !phone) return { ok: false };
  // Only the newest code works, and only once.
  if (findLatestCode(db, phone)?.id !== row.id) return { ok: false };
  if (!consumeCode(db, row.id, now)) return { ok: false };

  const person = findPersonByPhone(db, phone);
  if (!person || !hasAnyRole(findRoles(db, person.id))) return { ok: false };

  const token = randomBytes(32).toString("base64url");
  insertSession(db, {
    tokenHash: hashToken(token),
    personId: person.id,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    now,
  });
  return { ok: true, token };
}

export type Viewer = { personId: number; roles: Roles };

/** The signed-in person behind a session token, with their current roles. */
export function findViewer(
  db: Db,
  token: string | undefined,
  now: Date,
): Viewer | undefined {
  if (!token) return undefined;
  const session = findSessionByHash(db, hashToken(token));
  if (!session || session.expiresAt <= now.toISOString()) return undefined;
  const roles = findRoles(db, session.personId);
  if (!hasAnyRole(roles)) return undefined;
  return { personId: session.personId, roles };
}

export function logout(db: Db, token: string | undefined): void {
  if (token) deleteSessionByHash(db, hashToken(token));
}

let dummy: Promise<string> | undefined;
/** A real argon2 hash of no real code, for equal-time failures. */
function dummyHash(): Promise<string> {
  dummy ??= Bun.password.hash("not-a-code");
  return dummy;
}

/** Session tokens are random, so a fast hash is enough for lookup at rest. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
