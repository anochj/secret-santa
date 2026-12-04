# 0032. Organizers can change a phone number after Start

- Date: 2026-12-04
- Status: Accepted

## Context
People change numbers mid-season. Removing and re-adding someone loses their wishlist and history, and is blocked after Start (decision 0012). The phone lives on the person, and pairings point at the participant, so changing the number keeps everything.

After Start, an organizer could move someone's number to a phone they control, log in or text Santa as that person, and learn their recipient. Before Start they can already do the same by removing and re-adding someone.

## Decision
- An organizer can change a participant's phone at any status. It's refused if invalid, if someone else has the number, or, when it actually changes, on an archived event.
- No guard against the hijack above. Organizers already choose every number, so they're trusted with them.
- That trust stops at their own event. The number is the login for every role a person has, so only the superadmin can change the number of someone who is superadmin or organizes any event. Otherwise an organizer could take over the superadmin's login when the superadmin plays in their event. Found in a Codex review.
- The dashboard sends the phone only when it was edited, so saving a stale page can't put an old number back.

## Alternatives considered
- Text the old number when it changes, so a hijack is visible. Rejected for now: one more message and test for a risk the organizer can already create before Start.
- Only the superadmin can change a phone after Start. Rejected: the superadmin would handle every changed number by hand.

## Consequences
Secrecy against the organizer rests on trust for phone numbers, before and after Start. Sessions belong to the person, so a device already logged in stays logged in after the number changes.

Two small races are accepted: a scheduler tick already contacting someone keeps the number it read for the rest of that tick, and an SMS reply being written when the number changes still goes to the number that texted.
