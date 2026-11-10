import type { AppType } from "@secret-santa/api";
import { hc } from "hono/client";

/** Typed client for the API. Requests go same-origin (proxied in dev). */
export const api = hc<AppType>(window.location.origin);
