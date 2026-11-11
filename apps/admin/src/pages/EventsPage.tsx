import { type FormEvent, useCallback, useEffect, useState } from "react";
import { api, type EventList, type Me, send } from "../api";

export function EventsPage({ me }: { me: Me }) {
  const [list, setList] = useState<EventList | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api.events.$get();
    if (res.ok) setList(await res.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const outcome = await send(api.events.$post({ json: { name } }));
    if (!outcome.ok) return setError(outcome.message);
    setName("");
    setError(null);
    await load();
  };

  if (!list) return <p>Loading…</p>;
  return (
    <section className="stack">
      <h1>Events</h1>
      {me.superadmin &&
        list.failedWebhooks !== null &&
        list.failedWebhooks > 0 && (
          <p className="warning">
            {list.failedWebhooks} webhook{list.failedWebhooks === 1 ? "" : "s"}{" "}
            failed and wait for a replay.
          </p>
        )}
      {list.events.length === 0 ? (
        <p>No events yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Status</th>
              <th>People</th>
              <th>Organizers</th>
            </tr>
          </thead>
          <tbody>
            {list.events.map((event) => (
              <tr key={event.id}>
                <td>
                  <a href={`#/events/${event.id}`}>{event.name}</a>
                </td>
                <td>
                  <span className={`badge ${event.status}`}>
                    {event.status}
                  </span>
                </td>
                <td>{event.participantCount}</td>
                <td>
                  {event.organizers
                    .map((o) => `${o.name} (${o.phone})`)
                    .join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {me.superadmin && (
        <form onSubmit={create} className="row">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New event name, e.g. Family Christmas 2026"
            required
          />
          <button type="submit">Create event</button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
