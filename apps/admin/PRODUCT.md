# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One web dashboard serves three roles, and the design weighs the first two equally:

- **Organizers:** a family member or friend running one group's Secret Santa. They add people by phone number, set exclusions, run pairing, press Start, then check who has been reached. They set up on a laptop and check progress on a phone.
- **Participants:** anyone in an event, mostly on a phone. They check who they're buying for and that person's wishlist, manage their own wishlist, and choose how Santa contacts them.
- **Superadmin:** Anoch. Creates events, assigns organizers, replays failed webhooks.

## Product Purpose

Secret Santa where Santa actually calls you. Participants talk to a voice Santa by phone and SMS with no app to install; the dashboard is where organizers run the event and participants look things up. Success is running the 2026 family Secret Santa end to end without anyone learning who has whom.

## Positioning

The organizing is done by a phone character, not a form. The dashboard is the quiet back office behind a Santa who calls people by name, in their language, and keeps the secret.

## Operating Context

- An event moves through Draft, Paired, Started, Archived. Pairing can be re-run until Start; Start is irreversible and triggers calls to everyone.
- Event details (date, gift deadline, location, budget, theme, notes) are all optional and can change until the last minute.
- Per-participant progress: welcomed or not, missed calls, wishlist size, last contact, contact method.
- Everyone is in Toronto. Languages are English and informal Eelam Tamil (calls only).
- Sign-in is a 6-digit SMS code.

## Capabilities and Constraints

- No dashboard role ever sees pairings or message contents. Organizers see only their own events. Participants see their own recipient only once the event has started.
- Components come from shadcn/ui (user requirement); the app is Vite + React under Bun.
- Every screen must work on a phone; organizer screens also get heavy laptop use.

## Brand Commitments

- Christmas themed, festive and friendly. Ease of use is never traded for theme.
- Chosen on 2026-12-03 after two earlier rounds were rejected as generic: a high-quality, dashboard-like SaaS product in plain black and white, with Christmas characters (Santa, an elf, a reindeer, a snowman, gingerbread, a penguin) and the classic clichés throughout ("The Nice List", "Naughty pairs", "Send the sleigh", "sleeps until Christmas Eve"). This "Storybook" direction replaced the earlier blue/green/red palette and the "not over the top" rule.
- Playful words never hide what an irreversible action does: the confirm dialog says it plainly (Start, Archive, Remove).

## Evidence on Hand

No logo or photography exists. The six character avatars are hand-drawn SVG in `src/components/character.tsx`. Real copy lives in `src/pages/*.tsx`. Names and phone numbers in mockups are synthetic.

## Product Principles

1. The secret is sacred: no screen hints at who has whom.
2. The next step is always obvious, especially before the irreversible Start.
3. Warmth comes from Santa's voice and small details, not from decoration on working controls.
4. The same screens work at a kitchen table on a laptop and on a phone in a store aisle.

## Accessibility & Inclusion

Family audience across ages, including older relatives. Status is never shown by color alone (red-green color blindness), and text stays readable at small phone sizes.
