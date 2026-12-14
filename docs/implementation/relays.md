# Relays

Anonymous messages between a giver and their receiver, as of 2026-11-10 ([decision 0021](../decisions/0021-relays-in-mvp.md)).

## Lines

Every relay travels along one pairing, in `relay_messages` with a `direction` ([decision 0010](../decisions/0010-relay-messages-reference-pairing.md)). Code talks about *lines* from one participant's side: `my_giftee` (the person I buy for) and `my_santa` (whoever buys for me). A message I send on `my_giftee` arrives on their `my_santa` line, and the reverse.

`findPairingAsGiver` finds my giftee. `findPairingAsReceiver` finds my Secret Santa: it's the one query that filters pairings by receiver, only `sendRelay` calls it, and the giver it finds never leaves that function. `relay.test.ts` scans the source to make sure no other file filters by `pairings.receiverId`.

## Sending

`sendRelay(db, sms, { from, to, body, urgency }, now)`:

1. Finds the sender's pairing on line `to`. Nothing while the event isn't `active`.
2. Refuses a body containing the sender's name, any part of it three letters or longer, or their pronunciation alias, as whole words. The SMS tool tells the agent to rewrite. Relays from calls are redacted to "someone" first, since extraction can't be asked again.
3. Urgency is the higher of the sender's (from their words) and the gift deadline's: within 3 days is high, within 7 is medium.
4. In one transaction: stores the relay, cancels the sender's own pending relay calls on that line (they've answered), and queues the receiver's topics:
   - an SMS topic, due now;
   - a call topic if the channel router says call (`routeChannel`, [decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)): `call` or not set, for medium and high; `important_only`, for high only; `sms`, never. A low-urgency relay is a text only, for everyone. It's due now (high) or in 4 hours (medium). When it comes due the scheduler asks the router again with their current contact method, and cancels it if they've switched to texts since; the text already reached them.
5. Delivers the SMS straight away, unless the receiver is in quiet hours; then the scheduler sends it when they end.

Senders: the SMS tools `message_my_giftee` and `message_my_santa`, and `relays` in post-call extraction.

**Picking the line.** People mix up the names: many say "my Secret Santa" for the person they're buying for. In December 2026 a participant twice asked Santa to "tell my secret Santa to put something on their wishlist", and both went to their own Secret Santa, because the SMS agent followed the label. Now the SMS prompt, both tool descriptions, the voice prompt and the extraction schema pick the line from what the message is about. A message that helps the sender pick a gift (a wishlist nudge, a size question) goes to `my_giftee`. One that helps someone pick a gift for the sender (their own size, what they meant by an item, thanks) goes to `my_santa`, and an answer goes back to whoever sent the message. When the content doesn't settle it, the role words do ("the person I'm buying for"). If neither does, Santa asks, and extraction leaves the message out. Confirmations name the receiver by role ("Sent to the person you're buying for"), so a wrong guess shows up straight away. A live check against the SMS model passed for wishlist nudges, size questions, a size answer, an item clarification, thanks and a role-named greeting, and Santa asked first on "tell my secret santa merry christmas".

**Clear messages.** Santa makes sure a relay can be answered without seeing the sender's chat: it names the item and keeps what they asked. A vague ask ("find out about the scarf") gets a question back first (which one, what size). Before this, a giver's "I want to know about the [item] detail too" went out as "Could you share any helpful details about [item]?", which the receiver couldn't really answer. Naming the person they're buying for counts as asking for `my_giftee`.

Only those two lines exist, so a message for anyone else by name can't be sent. The voice and SMS prompts tell Santa to say so and offer the two lines instead, never to promise it, and never to guess whether a named person is their Secret Santa. Extraction leaves such a message out even if Santa agreed to it. Before this, Santa told a caller it would say hi to a relative they named, and nothing went out.

## Delivery

- **SMS**: "A message from your Secret Santa: …" or "A message from the person you're buying for: …", stored as a Santa SMS with `relay_line` set, so memory labels it `[from your Secret Santa]` ([decision 0022](../decisions/0022-agent-context-window.md)). The text goes out as soon as it's queued, and the minute tick sends any that are held or retrying. Whichever gets there first claims the topic (`claimTopic` pushes its due time 30 minutes on) and sends it, so a tick that lands mid-send can't send it twice. If the process dies mid-send, the claim runs out and it's sent again.
- **Calls**: pending relay call topics feed the `relay_news` call variable, and the voice prompt reads them out. Any call covers them: the scheduler marks them done when it places a call, and post-call processing marks done the ones queued by the time the call started (relay topics stamp `created_at` with the service's clock for this). A relay that arrives during a call stays pending. A due relay call topic makes the scheduler call, like a callback, but a medium or low one waits until 2 days after Santa's last call ([0026](../decisions/0026-proactive-topics-and-contact-rules.md)). A high one calls at once. Someone whose welcome is exhausted gets no relay calls, only the text. Any text from the receiver to Santa also marks done the waiting relay calls whose text already reached them.

## Known limits

- A sender can still give themselves away by what they ask, not their name ("it's your brother, what size?"). The prompts tell the model to strip that; code only checks names.
- Relays aren't limited ([decision 0021](../decisions/0021-relays-in-mvp.md)).

## Guards (December 2026)

- A relay holding the last seven digits of the sender's phone number, in any format, isn't sent (`containsPhone`): a number gives the sender away like a name. On calls it's dropped and left out of the confirmation.
- A relay over 1,400 characters isn't sent, so the text with its framing stays within one SMS; the SMS agent is told to shorten it.
- The one-hour duplicate guard stands down once the other side has sent anything since: "Yes please!" to a new question is a new answer.
- Routing order, the same in SMS, voice and extraction: a plain role ("the person I'm buying for") or a correction wins; then what the message is about; then ask. The bare words "my Secret Santa" don't count, since people mix them up.
