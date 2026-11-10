# Implementation notes

One file per feature (`pairing.md`, `sms-agent.md`, `elevenlabs.md`, …), written when the feature lands and updated when you learn something non-obvious. Record:

- How it actually works end to end, especially flows that span several files.
- Gotchas, edge cases, and anything that bit during real-phone testing.
- External payload shapes and quirks (Twilio, ElevenLabs): which fields we rely on and how signatures are verified.
- How to test or simulate it locally without paid minutes.

Skip what's obvious from reading the code. Link the relevant decision records instead of restating them.
