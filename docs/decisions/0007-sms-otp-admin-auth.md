# 0007. Admin login by SMS one-time code

- Date: 2026-11-09
- Status: Accepted. Amended by [0018](0018-shared-instance-roles.md): everyone signs in, not only admins.

## Context
The admin dashboard is on a public URL alongside the webhooks. Twilio is already in the stack, and phone number is already the identity key.

## Decision
Enter a phone number, receive a 6-digit code by SMS, and exchange it for a session. Codes are hashed at rest, single use, expire after 5 minutes, and lock after 5 wrong attempts, with send limits per phone. Only people with the admin flag get a session, but the response is identical whether or not the number is an admin's. The session token is stored hashed and sent only as an httpOnly, secure cookie, and is deleted on logout.

## Alternatives considered
- Passwords: more to manage for one organizer. OAuth: an external dependency for a single user.

## Consequences
SMS delivery has to work before the dashboard is usable, which ties into the carrier registration risk. The same login can serve a P2 participant dashboard.
