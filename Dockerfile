# One image for Railway (decision 0030): the API serves the built dashboard and
# runs the scheduler, so this is the whole app. The API runs from source; the
# build step only builds the dashboard.
FROM oven/bun:1.3.5

WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile && bun run build

# Runs as root so it can write to the Railway volume mounted at /app/data,
# where the default DATABASE_PATH (../../data/santa.db) points. Bun is started
# directly, not through `bun run`, so Railway's SIGTERM reaches the app.
WORKDIR /app/apps/api
CMD ["bun", "src/index.ts"]
