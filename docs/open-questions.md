# Open questions

Questions waiting on Anoch. Don't silently pick an answer; ask, then record the outcome in [decisions/](decisions/) and remove it here.

2. **tsconfig naming.** The PRD layout shows `tsconfig.base.json`; the repo has a root `tsconfig.json` that apps extend. Rename, or update the PRD?
3. **API entry location.** The PRD puts the entry at `apps/api/src/index.ts`; the skeleton has `apps/api/index.ts`, and its `dev`/`build` scripts point there. Move it when `src/` is created?
4. **`schema.sql`.** The PRD says the full data spec is in `schema.sql`, which isn't in the repo. Is there a draft, or should the Drizzle schema be written from the PRD table?
5. **Default LLM provider.** OpenAI or Gemini for the first implementation, and which models for the SMS agent vs extraction?
6. **Twilio number type and carrier registration.** Which number type (Canadian local, toll-free, etc.), and what registration does SMS need? The PRD flags this as something to check early.
7. **Event dates.** What's the 2026 event date and gift deadline? This sets the real deadline for P0.
8. **Public HTTPS for webhooks.** Reverse proxy or tunnel in the homelab, and what hostname?
9. **Serving the built dashboard.** Should the API process serve `apps/admin/dist` as static files (one process, same origin for the session cookie, matching [decision 0006](decisions/0006-single-process-sqlite.md)), or should the reverse proxy serve it and forward API paths?
