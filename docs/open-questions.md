# Open questions

Questions waiting on Anoch. Don't silently pick an answer; ask, then record the outcome in [decisions/](decisions/) and remove it here.

1. **Default LLM provider.** OpenAI or Gemini for the first implementation, and which models for the SMS agent vs extraction?
2. **Twilio number type and carrier registration.** Which number type (Canadian local, toll-free, etc.), and what registration does SMS need? The PRD flags this as something to check early.
3. **Event dates.** What's the 2026 event date and gift deadline? This sets the real deadline for P0.
4. **Public HTTPS for webhooks.** Reverse proxy or tunnel in the homelab, and what hostname?
5. **Serving the built dashboard.** Should the API process serve `apps/admin/dist` as static files (one process, same origin for the session cookie, matching [decision 0006](decisions/0006-single-process-sqlite.md)), or should the reverse proxy serve it and forward API paths?
6. **SMS opt-out (STOP).** Twilio blocks messages to a number that texted STOP, and sends then fail. Should we also record the opt-out (for example `people.sms_opted_out_at`) so the channel router picks a call instead of failing? Or is it enough to treat Twilio's error as "SMS unavailable"?
