# Dashboard

The organizer and superadmin side of `apps/admin`, as of 2026-11-10 ([decision 0018](../decisions/0018-shared-instance-roles.md)). The participant view comes next.

## Running it

- **Production**: `bun run build` builds `apps/admin/dist`; the API serves it at `/` with `serveStatic` (`apps/api/src/index.ts`), on the same origin as `/api` ([decision 0019](../decisions/0019-cloudflare-tunnel-single-origin.md)).
- **Development**: `bun run dev` runs the API and Vite; Vite proxies `/api` and `/health` to the API.
- **First sign-in**: create the superadmin with `add-superadmin` ([auth.md](auth.md)), then sign in with an SMS code.
- Pages use hash routes (`#/`, `#/events/3`), so the server only ever serves `index.html`.

## API (`/api`, all behind `requireSession`)

| Route | Who |
| --- | --- |
| `GET /events` | Superadmin: all events and the failed-webhook count. Organizer: their own. |
| `POST /events` | Superadmin |
| `GET /events/:id`, `PATCH /events/:id` | Superadmin or that event's organizer |
| `POST /events/:id/organizers` | Superadmin |
| `POST /events/:id/participants`, `PATCH`/`DELETE …/participants/:pid` | Superadmin or organizer |
| `POST /events/:id/exclusions`, `DELETE …/exclusions/:xid` | Superadmin or organizer |
| `POST /events/:id/pair`, `/start`, `/archive` | Superadmin or organizer |

An event the viewer doesn't manage is a 404, so organizers can't tell other events exist. Mutations answer `{ ok: true }` or `{ ok: false, message }`, and the page shows the message as is. Dates come in as Toronto `YYYY-MM-DD` and are stored as noon (event date) or 23:59 (gift deadline) Toronto time; the budget comes in as whole dollars.

## What each role sees

- **Organizer**: setup, the pairing *count*, and per participant: name, phone, language, contact method, welcomed (with attempts, or "gave up after 6 calls"), wishlist item count, last contact, and the last delivery error.
- **Superadmin**: the same, plus wishlist contents, and the failed-webhook count on the events list.
- **Nobody**: pairings, message contents or transcripts. A test checks the event view has no giver, receiver or recipient fields.

## Rules (`setup.service.ts`)

- Participants are added by phone. A known number is reused as is (name and language on file are kept); a new number needs a name. A number already in another non-archived event is refused with "This number is already in another active Secret Santa." and nothing more.
- Participants and exclusions change only in `draft` or `paired`; a change while `paired` clears the pairings and returns the event to `draft` ([decision 0012](../decisions/0012-event-lifecycle.md)).
- Removing someone deletes their wishlist, messages, calls, topics and exclusions.
- Event details can change at any status except `archived`. Archiving cancels the event's topics on the next scheduler tick.

## Not done

- **Cap hits** aren't recorded anywhere yet, so the superadmin can't see them. When a cap blocks contacts, the topic is just postponed.
- **Replaying failed webhooks** is P1; the dashboard only counts them.
- **Changed event details after Start** don't tell anyone yet (P1 reminders).
- **Start was clicked through only in tests.** A local browser run covered login, details, exclusions, the nameless-number error, and pairing; pressing Start would have placed real calls.
