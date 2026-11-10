# 0013. Per-person language: English or informal Eelam Tamil

- Date: 2026-11-10
- Status: Accepted

## Context
Some family members speak only Tamil and rely on calls. They speak informal Eelam (Sri Lankan) Tamil, and LLMs tend to drift towards Indian or formal written Tamil.

## Decision
- `people.language` is `en` or `ta`, defaults to `en`, and is set by the organizer. It's on `people` because it doesn't change between events.
- `ta` means informal Eelam Tamil. It applies to calls only: Santa's voice prompt, and Santa's spoken translation of wishlist items.
- SMS is always English, for everyone.
- Wishlist items are stored in English. Post-call extraction translates Tamil speech when it writes them, and Santa translates back when reading them out.
- For Tamil speakers, Santa recaps their own wishlist near the start of each call, since they may not read the English confirmation SMS.

## Alternatives considered
- Tamil SMS. Dropped: Tamil speakers use calls, and Tamil script halves the characters per SMS segment.
- Store items in the language they were said. Dropped: givers would get mixed-language wishlists, and English items are easier to check in the dashboard.

## Consequences
Prompt files need Eelam Tamil style examples, ideally real family phrasing from Anoch. Extraction must handle Tamil transcripts and its tests should include one.
