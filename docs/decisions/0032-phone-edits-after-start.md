# 0032. Organizers can change a phone number after Start

- Date: 2026-12-04
- Status: Accepted

## Context
People change numbers mid-season. Removing and re-adding someone loses their wishlist and history, and is blocked after Start (decision 0012). The phone lives on the person, and pairings point at the participant, so changing the number keeps everything.

After Start, an organizer could move someone's number to a phone they control, log in or text Santa as that person, and learn their recipient. Before Start they can already do the same by removing and re-adding someone.

## Decision
- An organizer can change a participant's phone at any status. It's refused if invalid, if someone else has the number, or, when it actually changes, on an archived event.
- No guard against the hijack above. Organizers already choose every number, so they're trusted with them.

## Alternatives considered
- Text the old number when it changes, so a hijack is visible. Rejected for now: one more message and test for a risk the organizer can already create before Start.
- Only the superadmin can change a phone after Start. Rejected: the superadmin would handle every changed number by hand.

## Consequences
Secrecy against the organizer rests on trust for phone numbers, before and after Start. Sessions belong to the person, so a device already logged in stays logged in after the number changes.
