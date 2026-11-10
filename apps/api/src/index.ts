import { createApp } from "./app";
import { parseEnv } from "./env";

const env = parseEnv(process.env);
const app = createApp();

const server = Bun.serve({ port: env.PORT, fetch: app.fetch });
console.log(`API listening on ${server.url}`);
