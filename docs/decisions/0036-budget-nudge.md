# 0036. Santa nudges on over-budget wishlist items, then adds them

- Date: 2026-12-05
- Status: Accepted

## Context
People added wishlist items clearly over their event's budget, and Santa added them without a word. Items have no price, so only the model can guess what something costs.

## Decision
When an item is clearly over the budget, Santa mentions the budget once, lightly, and asks if there's something in that range instead. If they still want it, Santa adds it. If the budget isn't decided, or the price isn't clear, Santa just adds it. This is a prompt rule in `santa-voice.md` and `sms-agent.md`; extraction already records only where the caller ended up. Items already on lists are left alone, and Santa doesn't comment on them when reading a giftee's list.

## Alternatives considered
- Refusing over-budget items. Rejected: a wrong price guess would block a fair item.
- An estimated price on each item, checked in code. Rejected: the estimate is still the model's guess, and it adds a field and tests for no better answer.

## Consequences
Someone can still put an expensive item on their list by insisting. Santa's price judgment is only as good as the model's.
