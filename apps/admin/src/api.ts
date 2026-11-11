import type { AppType } from "@secret-santa/api";
import { hc, type InferResponseType } from "hono/client";

/** Typed client for the API. Requests go same-origin (proxied in dev). */
export const api = hc<AppType>(window.location.origin).api;

export type Me = InferResponseType<typeof api.auth.me.$get, 200>;
export type EventList = InferResponseType<typeof api.events.$get, 200>;
export type EventView = InferResponseType<
  (typeof api.events)[":eventId"]["$get"],
  200
>;
export type Participant = EventView["participants"][number];
export type MyPageData = InferResponseType<typeof api.me.$get, 200>;

export type Outcome = { ok: true } | { ok: false; message: string };

/**
 * Awaits a mutation and reduces it to ok or the server's message. Every
 * dashboard mutation answers `{ ok }` or `{ ok: false, message }`.
 */
/** What `send` needs from a Hono client response. */
export type Sendable = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

export async function send(request: Promise<Sendable>): Promise<Outcome> {
  try {
    const res = await request;
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
    };
    if (res.ok && body.ok !== false) return { ok: true };
    return {
      ok: false,
      message: body.message ?? `Something went wrong (${res.status}).`,
    };
  } catch {
    return { ok: false, message: "Couldn't reach the server." };
  }
}
