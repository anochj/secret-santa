# Dashboard

`apps/admin`, as of 2026-11-10 ([decision 0018](../decisions/0018-shared-instance-roles.md)): the organizer and superadmin pages, and each participant's own page.

## Running it

- **Production**: `bun run build` builds `apps/admin/dist`; the API serves it at `/` with `serveStatic` (`apps/api/src/index.ts`), on the same origin as `/api` ([decision 0019](../decisions/0019-cloudflare-tunnel-single-origin.md)).
- **Development**: `bun run dev` runs the API and Vite; Vite proxies `/api` and `/health` to the API.
- **First sign-in**: create the superadmin with `add-superadmin` ([auth.md](auth.md)), then sign in with an SMS code.
- Pages use hash routes (`#/`, `#/events/3`, `#/me`), so the server only ever serves `index.html`. Participants who don't organize only ever see `#/me`; organizers who also take part get a link to it.

## Look

The "Storybook" look, chosen 2026-12-03, on shadcn/ui and Tailwind v4 ([decision 0029](../decisions/0029-shadcn-tailwind-dashboard.md)). The visual rules live in `apps/admin/DESIGN.md`, the audience and constraints in `apps/admin/PRODUCT.md`.

- **Tokens** are in `src/index.css`: black and white, with shadcn's variables plus `--hero`, `--subtle`, and tinted pairs for chips (`--success`, `--warning`, `--wish`). Light only.
- **Characters**: `src/characters.ts` lists the cast and `characterFor(id)` gives each person a stable one; `src/components/character.tsx` draws them (plus `Present` and the `CastLineup` used in heroes). They are decorative (`aria-hidden`); the name is always beside them.
- **Components** from shadcn are in `src/components/ui/`, tuned to DESIGN.md (pill buttons, `hero` / `hero-outline` and `text` / `text-destructive` variants, 40px fields). Add more with `bunx --bun shadcn@latest add <name>` from `apps/admin`, then check them against DESIGN.md.
- **Shared pieces** in `src/components/`: `layout.tsx` (Page, Hero, Section, Card, Chip, Fields, Inset, List), `status.tsx` (`StatusBadge`, `notify` for toasts) and `confirm-button.tsx` (the in-page dialog that replaced `window.confirm`).
- **Copy**: section titles use the clichés ("The Nice List", "Naughty pairs", "Head elves", "Letters from Santa", "My stocking"); hints and dialogs say plainly what things do.
- `sleepsUntil` (in `src/format.ts`) counts Toronto calendar days to the event date for the countdown.
- **Sign-in code** uses shadcn's `InputOTP`: six boxes, digits only, `one-time-code` autofill; Sign in stays disabled until all six are in.
- **New workshop** (superadmin) is a dashed card at the end of the workshop grid that opens into a name field; Escape or Cancel closes it.

## API (`/api`, all behind `requireSession`)

| Route | Who |
| --- | --- |
| `GET /events` | Superadmin: all events and the failed-webhook count. Organizer: their own. |
| `POST /events` | Superadmin |
| `GET /events/:id`, `PATCH /events/:id` | Superadmin or that event's organizer |
| `POST /events/:id/organizers` | Superadmin |
| `POST /events/:id/participants`, `PATCH`/`DELETE …/participants/:pid` | Superadmin or organizer |
| `POST /events/:id/participants/bulk` `{ text }` | Superadmin or organizer |
| `POST /events/:id/exclusions`, `DELETE …/exclusions/:xid` | Superadmin or organizer |
| `POST /events/:id/pair`, `/start`, `/archive` | Superadmin or organizer |

An event the viewer doesn't manage is a 404, so organizers can't tell other events exist. Mutations answer `{ ok: true }` or `{ ok: false, message }`, and the page shows the result as a toast, the server's message as is. Dates come in as Toronto `YYYY-MM-DD` and are stored as noon (event date) or 23:59 (gift deadline) Toronto time; the budget comes in as whole dollars.

## What each role sees

- **Organizer**: setup, the pairing *count*, and per participant: name, phone, language, contact method, welcomed (with attempts, "couldn't reach them", or "Welcomed by text" when Santa's welcome text did it rather than a call or their own text, from the welcome topic's `WELCOMED_BY_TEXT` payload, `welcomedByText` in `welcome-plan.ts`, [decision 0034](../decisions/0034-two-welcome-calls.md)), wishlist item count, the last delivery error, an Announcement card once the event is active ([announcements.md](announcements.md)), and a "Needs attention" line with generic reasons for the organizer to reach out ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). `attentionReasons` (`events/attention.ts`, pure) gives: couldn't reach them for the welcome (welcome exhausted, still not onboarded; no longer happens since [decision 0034](../decisions/0034-two-welcome-calls.md) ends every welcome with a text); wishlist still empty (nudge exhausted, no items, no "surprise me"); not answering (Santa's last 3 calls weren't `completed` and nothing from them since the oldest, meaning no text and no `completed` call, since a screener's words are stored as theirs; a call still `initiated` or `in_progress` is skipped for an hour while its outcome comes in). The reasons never mention relays, recipients or pairings, and `surprise_me_at` itself isn't sent.
- **Nothing on a row moves when someone else acts.** The organizer is often a participant, and so is the superadmin. If a relay or a recipient update showed up on the dashboard, they could message their Santa, or add an item, and watch whose row changes. So there's no last-contact time (Santa's relay texts, and the receiver's reply, would move it), the delivery error and "not answering" ignore relay and recipient-update topics and the calls they set off (`OWN_TOPIC_KINDS` in `events.queries.ts`, read from the call's `scheduled_contact_id`, which names the person's own topic only if it would have called by itself), a relay call that fails to start leaves the error on the relay alone, relays never call someone not yet welcomed (that call would add a welcome try), and `dashboard.service.test.ts` checks every row stays the same.
- **What it can't hide:** what the receiver chooses to do. If they reply to a relay, add items or answer a call because of it, their own row moves (their reply clears "not answering", say). The line is that nothing Santa does on its own because of another participant shows up.
- **Accepted risk:** two timing leaks remain through "not answering" and the delivery error, which are built from the call history relays change. They need an organizer who plays and times relays against their Santa's calls ([decision 0028](../decisions/0028-dashboard-relay-timing-risk.md)).
- **Superadmin**: the same, plus wishlist contents, and the failed-webhook count on the events list.
- **Nobody**: pairings, message contents or transcripts. A test checks the event view has no giver, receiver or recipient fields.

## Participant page (`/api/me`)

| Route | Does |
| --- | --- |
| `GET /api/me` | Their event's details, contact method, quiet hours and wishlist, and `recipient` (name and wishlist) once the event is `active`, else `null` |
| `PATCH /api/me/preferences` | Contact method and quiet hours |
| `POST /api/me/wishlist` `{ description, url }` | Adds an item; a link with no description gets one from the URL (`describeLink`) |
| `DELETE /api/me/wishlist/:itemId` | Removes one of their own items; another person's ID matches nothing |

The participant comes only from the session (`roles.participantId`); no route takes a participant ID. The recipient shows their real name, not the pronunciation alias. There's no messaging on the web; the page points them to Santa for relays ([decision 0021](../decisions/0021-relays-in-mvp.md)).

## Rules (`setup.service.ts`)

- Participants are added by phone. A known number is reused as is (name and language on file are kept); a new number needs a name. A number already in another non-archived event is refused with "This number is already in another active Secret Santa." and nothing more.
- **Paste a list** (`addParticipants`): one `Name, phone` per line, or a tab for rows copied from a spreadsheet; the phone is after the last separator, and blank lines are skipped (`participant-list.ts`, pure). Each line follows the rules above, in one transaction: the first line that fails adds nobody, and the message names the line ("Line 2 (Sam): This number is already in another active Secret Santa. Nobody was added."). At most 100 lines. New people get English and no contact method; known numbers keep what's on file. On the event page it's "Paste a list instead" under the add form. Not clicked through in a browser yet.
- Participants and exclusions change only in `draft` or `paired`; a change while `paired` clears the pairings and returns the event to `draft` ([decision 0012](../decisions/0012-event-lifecycle.md)).
- Removing someone deletes their wishlist, messages, calls, topics and exclusions.
- **Editing someone** (`editParticipant`) works at any status: name, phone, pronunciation, language and contact method. The phone changes on the person, so their pairing, wishlist and history stay with them even after Start; it's refused if invalid, if someone else already has the number, or, when it actually changes, if the event is archived. Only the superadmin can change the number of someone who is superadmin or organizes any event (403 otherwise). The form sends the phone only when it was edited. Old sessions stay logged in, since sessions belong to the person. No guard against an organizer moving a number to their own phone after Start ([decision 0033](../decisions/0033-phone-edits-after-start.md)). Not clicked through in a browser yet.
- Event details can change at any status except `archived`. Archiving cancels the event's topics on the next scheduler tick.

## Tab, icons and link previews

- `apps/admin/public/` holds `favicon.svg` (the Santa badge from `character.tsx`), `apple-touch-icon.png` (180×180, for "Add to Home Screen") and `og-image.png` (1200×630, the picture in a pasted link's preview). Vite copies the folder into `dist/`.
- The PNGs were rendered once from the character SVGs with headless Chrome. There's no script for it; to change them, edit and re-render by hand.
- `index.html` carries the description, Open Graph and `twitter:card` tags. Previews need absolute URLs, but only the API knows its domain, so the tags say `%PUBLIC_BASE_URL%` and `apps/api/src/index.ts` fills it in when it serves `/` (read once at startup). The Vite dev server leaves the placeholder as is, which is fine since nothing previews localhost.
- `robots` is `noindex, nofollow`: the app is private, and the sign-in page has no reason to be in search results.
- Each page names the tab with `useTitle` (`Sign in`, `Workshops`, `My stocking`, or the event's name, then `· Secret Santa`).
- Chat apps cache previews, sometimes for days. After changing the image or text, a link that was already shared may keep showing the old card.

## Not done

- **Cap hits** aren't recorded anywhere yet, so the superadmin can't see them. When a cap blocks contacts, the topic is just postponed.
- **Replaying failed webhooks** is P1; the dashboard only counts them.
- **Changed event details after Start** don't tell anyone yet (P1 reminders).
- **The restyle was checked in a browser against a mock API only** (sign-in, events, an event in each status, the Start dialog, the participant page, phone width). It hasn't been clicked through against the real API yet.
- **Start was clicked through only in tests.** A local browser run covered login, details, exclusions, the nameless-number error, pairing, and the participant page (link-only item, preferences, recipient shown, giver absent); pressing Start would have placed real calls.
