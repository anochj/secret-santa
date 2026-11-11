import { createHash, randomBytes, randomInt } from "node:crypto";
import type { Db } from "../../db/client";
import type { Sms } from "../../integrations";
import {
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
  updateLoginCode,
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

  // Everything up to the insert is synchronous, so simultaneous requests
  // can't all pass the limit check before any row exists.
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  insertLoginCode(db, {
    phone,
    codeHash: Bun.password.hashSync(code),
    expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    now,
  });
  await deps.sms.send({
    to: phone,
    body: `Your Secret Santa sign-in code is ${code}. It expires in 5 minutes.`,
  });
}

export type VerifyResult = { ok: true; token: string } | { ok: false };

/**
 * Exchanges a code for a session token. Wrong, expired, reused, superseded
 * and locked codes all fail the same way, and a number whose roles have gone
 * gets no session. It's synchronous on purpose: with one process and
 * synchronous SQLite, nothing can run between reading the code and recording
 * the attempt, so simultaneous guesses can't dodge the lockout or reuse a code.
 */
export function verifyLoginCode(
  db: Db,
  rawPhone: string,
  code: string,
  now: Date,
): VerifyResult {
  const phone = normalizePhone(rawPhone) ?? "";
  const row = phone ? findLatestCode(db, phone) : undefined;
  const usable =
    row !== undefined &&
    row.usedAt === null &&
    row.attempts < MAX_ATTEMPTS &&
    row.expiresAt > now.toISOString();
  // Always one hash check, against a dummy when there's no usable code, so
  // the time taken doesn't reveal whether a number has a code on file.
  const matches = Bun.password.verifySync(
    code.trim(),
    usable ? row.codeHash : dummyHash(),
  );
  if (!usable || !/^\d{6}$/.test(code.trim())) return { ok: false };
  if (!matches) {
    updateLoginCode(db, row.id, { attempts: row.attempts + 1 });
    return { ok: false };
  }
  updateLoginCode(db, row.id, { usedAt: now.toISOString() });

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

let cachedDummyHash: string | undefined;
/** A real argon2 hash of no real code, for equal-time failures. */
function dummyHash(): string {
  cachedDummyHash ??= Bun.password.hashSync("not-a-code");
  return cachedDummyHash;
}

/** Session tokens are random, so a fast hash is enough for lookup at rest. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
