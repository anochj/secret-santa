import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  // Relative paths resolve against the working directory, which is apps/api
  // when started through `bun run`.
  DATABASE_PATH: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

/** Parses env vars and throws a readable error listing every bad variable. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
