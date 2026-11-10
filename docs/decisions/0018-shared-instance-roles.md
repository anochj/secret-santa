# 0018. One shared instance with per-event organizers

- Date: 2026-11-10
- Status: Accepted. Amends [0001](0001-secrecy-by-architecture.md) and [0007](0007-sms-otp-admin-auth.md).

## Context
Anoch wants to hand the app to a friend to run their own Secret Santa as a test, on the same instance. The friend must not see Anoch's family, and Anoch doesn't want to add the friend's people for them. Participants should also be able to sign in and see their own information. The PRD had a single organizer, a non-goal of hosting other groups, and the participant dashboard in P2.

## Decision
**Roles**

| Role | Who | Can do | Sees |
| --- | --- | --- | --- |
| Superadmin | `people.is_admin` (Anoch) | Create events, assign organizers, everything an organizer can do on any event | Everything except pairings and message contents (transcripts, SMS bodies, relay bodies) |
| Organizer | New `event_organizers(event_id, person_id)`; needn't be a participant | Set up their own events: details, participants, exclusions, pairing, Start | Their events' setup, the pairing count, and per participant: onboarded, wishlist item count, last contact, missed calls, channel failures. No wishlist contents, messages or pairings |
| Participant | A person in a non-archived event | Edit their contact method and quiet hours, add and remove their own wishlist items | Their event's details, and once the event is `active`, their recipient's name and wishlist |

Everyone signs in with the same SMS one-time code ([decision 0007](0007-sms-otp-admin-auth.md)). A session is issued to any number that is a superadmin, an organizer, or a participant in a non-archived event; the login response is the same for every number. The web view has no messaging: relays are SMS and calls only.

**People**
- `people` stays global, one row per human. There is no list of people for anyone but the superadmin.
- Organizers add a participant by phone number. A known number is reused as is; a new number asks for name, pronunciation and language. Once someone is in their event, the organizer can see and edit that person. Edits apply to the one global row.
- A phone number can be in at most one non-archived event at a time. Adding a number that's already in one fails with "This number is already in another active Secret Santa" and nothing more.
- Participants can't add themselves.

**Unknown numbers.** A call or SMS from a number that isn't in a non-archived event gets one fixed line ("I don't have you on my list. Ask your organizer to add you") with no LLM, and nothing about any event.

## Alternatives considered
- Each tester self-hosts. Dropped: every tester would need their own Twilio number, carrier registration, ElevenLabs agent and server.
- Name, pronunciation and language per participant, so events never share person data. Dropped: Anoch prefers one person record, and an organizer only sees a person after entering their number.
- Join codes so participants add themselves. Dropped: organizers are in charge of who's in their event.

## Consequences
- An organizer can learn the name on file for a number they already know. Accepted: that person also becomes their participant and gets called.
- Every organizer and participant route is scoped to the session's person, and needs tests that another event's organizer or participant gets nothing.
- Because a phone is in one non-archived event at most, phone → person → participant is never ambiguous ([decision 0003](0003-people-vs-participants.md)).
- [Decision 0001](0001-secrecy-by-architecture.md)'s "admin routes can see everything" no longer holds: no role sees pairings or message contents, since organizers and the superadmin are usually participants too.
