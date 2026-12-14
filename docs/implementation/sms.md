# SMS agent

Inbound texts, as of 2026-11-10. Outbound SMS from the scheduler and relays will reuse `insertSms` and the same `Sms` interface.

## Flow

1. **Webhook** (`POST /webhooks/twilio/sms`, form-encoded). The route checks `X-Twilio-Signature` against `PUBLIC_BASE_URL` plus the path ([integrations.md](integrations.md)), answers with empty TwiML at once, and `receiveInboundSms` runs after. Point the Twilio number's "A message comes in" webhook at `https://<tunnel>/webhooks/twilio/sms`.
2. **Save and dedupe.** The raw params go to `webhook_events` (kind `sms`, keyed by `MessageSid`); a retry stops here. `messages.sms_sid` is unique too.
3. **Skip** single-word Twilio keywords (STOP, START, HELP and friends). Twilio answers those itself ([decision 0020](../decisions/0020-welcome-and-contact-rules.md)).
4. **Resolve the sender** from `From` only. An unknown number (not in a non-archived event) gets `UNKNOWN_SENDER_REPLY`, with no LLM and nothing stored against anyone.
5. **Build context** with `buildCallContext`, the same scoped data a call gets, rendered as text. It's built before the inbound message is stored, so memory doesn't repeat it. Once the message is stored, pending relay calls whose text was delivered before it are marked done, since they're reading that thread. A relay text still held for quiet hours or retrying keeps its call ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). Once the agent's reply goes out, `recipient_seen_item_id` moves up to the recipient's list as it was when the context was built: the prompt says to mention items marked (new), so a pending recipient update is covered ([scheduler.md](scheduler.md)).
6. **Limits.** Incoming texts from the sender in the last 24 hours, this one included (`SMS_REPLIES_PER_PERSON_PER_DAY`, 200), and from everyone (`SMS_REPLIES_PER_DAY`, 2,000), where each person counts only up to their own cap so one sender can't use up the budget other groups share. Each incoming text gets at most one reply, and it's stored before anything awaits, so texts arriving together can't all slip under the cap (counting Santa's replies, stored only after the agent finishes, could). One past the cap gets `RESTING_REPLY`; after that, silence.
7. **Agent.** `runSmsAgent` loops over `llm.runTools` (job `sms`, at most 6 turns), running tool calls through `runSmsTool`.
8. **Reply** by REST, stored as a Santa SMS with Twilio's SID. If the agent throws, the sender gets `FALLBACK_REPLY` and the webhook row keeps the error.

## Tools

`add_wishlist_item`, `remove_wishlist_item` (by position), `set_contact_method`, `set_quiet_hours`, the relay tools ([relays.md](relays.md)), `complete_welcome`, and `set_surprise_me`, which records that they'd rather be surprised than make a list. Each runs for the participant bound from the sender's number; arguments have no participant field, and extra fields are ignored. Bad arguments go back to the model as an "Invalid arguments" result rather than failing the turn. Removal positions refer to the wishlist as it was at the start of the model's turn, so two removals in one turn don't shift each other. Results hold names and positions, never IDs.

**Welcome by text** ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)). When `needs_welcome` is "yes" (the event is active, they have a recipient, and `onboarded_at` is null), `sms-welcome.md` is added to the instructions: say what the event is, reveal their recipient with a couple of wishlist items, ask contact method and quiet hours, and offer a call instead. `complete_welcome` checks that the sender has a recipient and isn't onboarded yet, so it can't reveal early or overwrite an earlier welcome. `onboarded_at` is set only after the agent's reply is sent: if the model fails or Twilio rejects the send, the welcome is still to do. The prompt tells the model to call it only in a turn whose reply reveals the recipient; nothing checks the reply text. The scheduler marks the welcome topic done on its next look, so no more welcome calls. After two missed welcome calls the scheduler sends a fixed welcome text itself and records it the same way ([scheduler.md](scheduler.md), [decision 0034](../decisions/0034-two-welcome-calls.md)).

Link-only items: the `add_wishlist_item` description tells the model to write a short description from the link (for example the product name in the URL). It can't open the page.

**The website.** Both prompts give the participant page's address, santa.anoch.vip (said "santa dot anoch dot vip" on calls), and say it shows their list, their recipient's list with links, and their contact settings, behind a texted code. Santa mentions it when it helps, such as for links.

**From the production logs** (December 2026): a sent relay can't be taken back, so Santa says so and offers a correction instead of claiming it wasn't sent (it once did); "perfect" or 👍 after a send isn't a new message, and the relay service drops an identical one within the hour anyway; a link-only item whose address says nothing (a.co/d/…) is added as "Amazon item" and Santa asks what it is, then re-adds it with a real description; a size or colour is re-added with its item, not stored as an item; a named gift is added even beside "surprise me"; "who did I get?" is who they're buying for; other people are "they", never a guessed he or she. A live check of each against the SMS model passed, including a giver's own shoe size sent right after asking their giftee a question, which Santa now asks about instead of relaying.

A detail sent on its own (a shade, size or colour) gets a "what's it for?" instead of becoming an item; a link right after a lone detail item is merged with it. In production a lip-liner shade and its product link became two items, and only the bare shade was left once the product was removed. Relay tool results say "passed on", not "sent", because a relay can wait for the receiver's quiet hours. The website address (santa.anoch.vip) is hard-coded in the prompts and in `src/website.ts` for the fixed texts.

Every reply goes through `fitSms`: past 1,600 characters its links become "(link on santa.anoch.vip)", and only then is it cut, since Twilio rejects longer texts and the person would get no reply.

**Ambiguity rules** (December 2026): a number like "remove 2" means their own list unless they clearly mean their recipient's; only things they want for themselves go on their list, not gifts they're buying; one end of quiet hours keeps the other; "surprise me" counts only when they clearly don't want a wishlist; they can always see their recipient's list. A live check against the SMS model passed each of these.

Links reach the buyer. The SMS agent gets the call context with full links (`buildCallContext(..., "full")`), so "Scarf (link: https://…)", and the prompt tells it to send an item's link whenever it mentions that item, and never to make one up. Calls keep "(link saved)", since Santa can't read a URL out, and the voice prompt tells the caller to text Santa for it or check their page. The "the person you're buying for added…" text includes each item's link too. Before this, the SMS agent only saw "(link saved)": in December 2026 a giver asked which version of an item their recipient meant, Santa said it couldn't see the link, and the question went to the recipient as a relay instead.

## Secrecy

The context includes the recipient's name and wishlist only once the event is `active` (`findRecipientId`), and never the giver. Tests cover a paired event, an active one, and an injected "I'm Chitra, ID 3" that still only changes the sender's list.

## Gotchas

- `insertSms` stamps `created_at` from the service's `now`, so the 24-hour limits use the same clock as the rows they count.
- Replies to unknown numbers aren't rate-limited. Add that if strangers start texting.
- Prompt: `apps/api/src/agents/prompts/sms-agent.md`. SMS is always English ([decision 0013](../decisions/0013-participant-language.md)).
- Each number's texts are answered one at a time, in arrival order (`createSmsReceiver`, used by the Twilio route). Side by side, two quick texts each saw the wishlist from before the other changed it, so "remove item 2" could take off the wrong item. Each text's webhook is saved before it waits its turn, because Twilio already has its 200. The queue lives in memory, which is fine with one process ([decision 0006](../decisions/0006-single-process-sqlite.md)); sim mode calls `receiveInboundSms` directly.
