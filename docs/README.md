# docs/

Persistent project memory. Code says *what*; these files say *why*, *how it actually behaves*, and *what's left*. Keep them current in the same change as the code they describe.

| File | Purpose | When to update |
| --- | --- | --- |
| [prd.md](prd.md) | Requirements: the source of truth for scope | Scope changes (also add a decision record) |
| [status.md](status.md) | What's built, per PRD requirement | When a requirement lands or is cut |
| [decisions/](decisions/) | Numbered decision records | Whenever you choose between real alternatives or deviate from the PRD |
| [implementation/](implementation/) | Per-feature notes: how it works, gotchas, payload shapes | When a feature lands or you learn something non-obvious |
| [open-questions.md](open-questions.md) | Unresolved questions for Anoch | When a question comes up; move it to a decision once answered |
| [local-setup.md](local-setup.md) | Getting the provider keys, filling in `.env`, running locally | When a key, env var or provider setting changes |
| [rehearsal.md](rehearsal.md) | Steps and pass criteria for the real-phone rehearsal that marks the MVP done | When setup steps or what to check change |
| [deploy.md](deploy.md) | Railway setup, shipping a fix, rolling back | When the hosting setup or a Railway setting changes |
| [handoffs/](handoffs/) | Briefs for the next feature: scope, what was decided, what to verify | Written before a feature starts; deleted, or folded into `implementation/`, once it lands |

Rules of thumb:

- Don't duplicate what the code or git history already records. Write down the non-obvious part.
- Dates are absolute (`2026-11-09`), never "yesterday" or "last week".
- If a doc turns out to be wrong, fix it or delete it. Stale memory is worse than none.
