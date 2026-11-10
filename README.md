# secret_santa

Minimal monorepo using [Bun workspaces](https://bun.com/docs/pm/workspaces).
The only app is `apps/api`, which currently contains a TypeScript starter.
The root holds shared tooling and the single lockfile.

Run from the repository root:

```bash
bun install
bun run dev
```

Check types and build:

```bash
bun run typecheck
bun run build
```

Run the built app:

```bash
bun run --filter @secret-santa/api start
```
