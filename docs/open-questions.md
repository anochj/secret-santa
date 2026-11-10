# Open questions

Questions waiting on Anoch. Don't silently pick an answer; ask, then record the outcome in [decisions/](decisions/) and remove it here.

1. **Default LLM provider.** OpenAI or Gemini for the first implementation, and which models for the SMS agent vs extraction?
2. **Event dates.** The 2026 date and gift deadline are still to be decided. The app doesn't need them (every detail is optional), but they set when Start has to happen, and so how much of P0 must be done by then.
3. **Public HTTPS for webhooks.** Reverse proxy or tunnel in the homelab, and what hostname?
4. **Serving the built dashboard.** Should the API process serve `apps/admin/dist` as static files (one process, same origin for the session cookie, matching [decision 0006](decisions/0006-single-process-sqlite.md)), or should the reverse proxy serve it and forward API paths?
5. **SMS opt-out (STOP).** Twilio blocks messages to a number that texted STOP, and sends then fail. Should we also record the opt-out (for example `people.sms_opted_out_at`) so the channel router picks a call instead of failing? Or is it enough to treat Twilio's error as "SMS unavailable"?
6. **A "calls only" flag.** Some family members don't read SMS or don't understand English, so updates like wishlist changes should reach them by call. Tamil speakers may already be covered by `language = ta` and English speakers by contact preference `call`, if the organizer can preset it in the dashboard so it never falls back to SMS. Is that enough, or should there be an organizer-set flag on the person? Anoch is unsure for now.
