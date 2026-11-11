# 0023. Send Santa's prompt on every call, and answer call screeners formally

- Date: 2026-11-11
- Status: Accepted. Amended by [0024](0024-prompt-sections-and-tone.md).

## Context
Santa's system prompt lived in `santa-voice.md` but only took effect once someone pasted it into the ElevenLabs dashboard, so the reviewed file and the live agent could drift apart. ElevenLabs accepts `conversation_config_override.agent.prompt.prompt` from the call-start webhook and in an outbound call's `conversation_initiation_client_data`. Overriding the prompt text leaves the agent's tools and LLM as configured. The docs don't say whether `{{variables}}` inside an overridden prompt get filled in; their examples build the text in code.

Santa's outbound calls come from a number most people haven't saved, so phones may screen them. iPhone (iOS 26, "Ask Reason for Calling") screens numbers not in Contacts and asks the caller why they're calling before the phone rings. Pixel's automatic Call Screen (US, Canada, UK, Australia, Ireland; English) screens spam, possibly faked numbers and first-time callers, never contacts. It asks who's calling and why, shows a transcript, and hangs up on calls it thinks are spam. Both skip screening while roaming. People calling Santa's number aren't screened.

## Decision
- Every call (inbound call-start and outbound start) sends the prompt as an override. The API fills in the variables itself, in one pass, and strips the reviewer comment. `dynamic_variables` are still sent, since ElevenLabs requires them and the first message uses one.
- The prompt has a "Call screening" section. A screener isn't voicemail, so Santa doesn't hang up on it. Santa drops the persona, speaks English, and says only the event name, the person's name and that it isn't urgent. The transcript shows on the phone's screen, so it never names the recipient, a wishlist or a message. When the person picks up, Santa goes back to normal.

## Alternatives considered
- Send the prompt with its placeholders and let ElevenLabs fill them. Dropped: not documented, and a miss would leave Santa reading `{{name}}`.
- Keep pasting the prompt as the only copy. Dropped: drift between the reviewed file and the live agent.
- A neutral first message for outbound calls, so screeners don't hear "Ho ho ho". Dropped for now: the greeting reveals nothing, and it would mean a second greeting to maintain.

## Consequences
The agent's Security tab must allow the **System prompt** override, or ElevenLabs rejects every call. The prompt is still pasted into the agent, for dashboard previews (they skip the webhook). Screening can't fix a number Pixel thinks is spam, but saving Santa as a contact skips screening on both platforms, so the missed-welcome SMS asks people to do that. It's the first text Santa sends, so the first three welcome calls may still be screened.
