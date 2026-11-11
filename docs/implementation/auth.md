# Auth

SMS one-time code login for every role, as of 2026-11-10 ([decisions 0007](../decisions/0007-sms-otp-admin-auth.md), [0018](../decisions/0018-shared-instance-roles.md)). The dashboard's login page comes with the dashboard branch.

## Routes (`/api/auth`)

| Route | Does |
| --- | --- |
| `POST /request-code` `{ phone }` | Always `{ ok: true }`, returned before any work. The code is sent in the background, only if the number has a role and is under its limits. |
| `POST /verify` `{ phone, code }` | On success, sets the `santa_session` cookie; otherwise 401, the same for every failure. |
| `POST /logout` | Deletes the session and clears the cookie. |
| `GET /me` | `{ superadmin, organizerEventIds, participant }` for the dashboard to pick its views. 401 without a session. |

`requireSession(db)` (`middleware/session-auth.ts`) guards dashboard routes and sets `viewer` (`{ personId, roles }`). Roles are re-read on every request, so archiving an event or removing an organizer takes effect at once.

## Rules

- **Who can sign in**: a superadmin (`people.is_admin`), anyone in `event_organizers`, or a participant in a non-archived event (`findRoles`). Numbers with no role get no code and no session.
- **Phones** are normalised with `normalizePhone`: ten digits get `+1`, and `+` forms are kept.
- **Codes**: 6 digits from `crypto.randomInt`, hashed with `Bun.password` (argon2), 5-minute expiry, single use. Only the newest code issued for a phone works, even after it's used, so older codes stay dead. 5 wrong tries lock it. Codes are never written to `messages`.
- **No races, no blocking**: argon2 runs async, off the event loop. Races are closed in SQL instead: a code request inserts its row (counted by the send limit) before it hashes; verify takes an attempt with one `UPDATE … WHERE attempts < 5` before checking, and uses the code up with one `UPDATE … WHERE used_at IS NULL` after. At most 8 verifications run at once; more get 429 straight away. Found by the Codex reviews on 2026-11-10.
- **Equal timing**: `/request-code` starts its work on a later turn of the event loop, so the hash never runs before the response, and verify always runs one argon2 check (against a dummy hash when there's no usable code). Known and unknown numbers take the same time on both endpoints.
- **Limits**: `LOGIN_CODES_PER_HOUR` (5) and `LOGIN_CODES_PER_DAY` (20) per phone, counted from `login_codes`.
- **Sessions**: 32 random bytes in the cookie, SHA-256 at rest (a random token needs no slow hash), 30 days. The cookie is `HttpOnly`, `Secure` and `SameSite=Strict`, which also covers CSRF since the dashboard is same-origin ([decision 0019](../decisions/0019-cloudflare-tunnel-single-origin.md)). Browsers accept `Secure` cookies on `http://localhost`, so local dev works.

## The first superadmin

The dashboard can't create one, so a script does:

```bash
bun run --filter @secret-santa/api add-superadmin -- "Anoch" 4165550123
```

It reads `DATABASE_PATH` from `apps/api/.env`, applies migrations, and creates the person or sets `is_admin` on the existing row.
