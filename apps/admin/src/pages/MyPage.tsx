import { type FormEvent, useCallback, useEffect, useState } from "react";
import { api, type MyPageData, type Sendable, send } from "../api";

const contactOptions = [
  { value: "call", label: "Phone calls" },
  { value: "sms", label: "Text messages" },
  {
    value: "important_only",
    label: "Texts, and calls only when it's important",
  },
] as const;

function day(iso: string | null): string {
  if (!iso) return "Not decided yet";
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "America/Toronto",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** A participant's own page: their event, preferences and wishlist, and their recipient once Santa reveals it. */
export function MyPage() {
  const [page, setPage] = useState<MyPageData | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    const res = await api.me.$get();
    if (res.ok) setPage(await res.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (request: Promise<Sendable>, success: string) => {
    const outcome = await send(request);
    setMessage(
      outcome.ok
        ? { ok: true, text: success }
        : { ok: false, text: outcome.message },
    );
    await load();
    return outcome.ok;
  };

  if (!page) return <p>Loading…</p>;
  const { event } = page;
  return (
    <section className="stack">
      <h1>Hi {page.name} 🎄</h1>
      {message && (
        <p className={message.ok ? "notice" : "error"} role="status">
          {message.text}
        </p>
      )}

      <div className="card stack">
        <h2>{event.name}</h2>
        <dl className="facts">
          <dt>Date</dt>
          <dd>{day(event.eventDate)}</dd>
          <dt>Gift deadline</dt>
          <dd>{day(event.giftDeadline)}</dd>
          <dt>Where</dt>
          <dd>{event.location ?? "Not decided yet"}</dd>
          <dt>Budget</dt>
          <dd>
            {event.budgetCents === null
              ? "Not decided yet"
              : `$${event.budgetCents / 100}`}
          </dd>
          {event.theme && (
            <>
              <dt>Theme</dt>
              <dd>{event.theme}</dd>
            </>
          )}
        </dl>
        {event.notes && <p>{event.notes}</p>}
      </div>

      <div className="card stack">
        <h2>Who you're buying for</h2>
        {page.recipient ? (
          <>
            <p className="big">{page.recipient.name}</p>
            {page.recipient.wishlist.length === 0 ? (
              <p className="hint">
                Their wishlist is empty so far. Ask Santa to pass them a
                question!
              </p>
            ) : (
              <ul>
                {page.recipient.wishlist.map((item, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: read-only list
                  <li key={i}>
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noreferrer">
                        {item.description}
                      </a>
                    ) : (
                      item.description
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="hint">
              Want to ask them something? Text or call Santa and he'll pass it
              on anonymously.
            </p>
          </>
        ) : (
          <p>
            Santa hasn't revealed pairings yet. He'll call you when he does.
          </p>
        )}
      </div>

      <Wishlist page={page} run={run} />
      <Preferences page={page} run={run} />
    </section>
  );
}

type SectionProps = {
  page: MyPageData;
  run: (request: Promise<Sendable>, success: string) => Promise<boolean>;
};

function Wishlist({ page, run }: SectionProps) {
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.me.wishlist.$post({
        json: { description, url: url.trim() || null },
      }),
      "Added to your wishlist.",
    );
    if (ok) {
      setDescription("");
      setUrl("");
    }
  };

  return (
    <div className="card stack">
      <h2>Your wishlist</h2>
      {page.wishlist.length === 0 ? (
        <p className="hint">
          Nothing yet. Add a few ideas so your Secret Santa has something to go
          on.
        </p>
      ) : (
        <ul>
          {page.wishlist.map((item) => (
            <li key={item.id}>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noreferrer">
                  {item.description}
                </a>
              ) : (
                item.description
              )}{" "}
              <button
                type="button"
                className="link danger"
                onClick={() =>
                  run(
                    api.me.wishlist[":itemId"].$delete({
                      param: { itemId: String(item.id) },
                    }),
                    "Removed.",
                  )
                }
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="old-grid">
        <label>
          What would you like?
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A blue wool scarf"
          />
        </label>
        <label>
          Link (optional)
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://…"
          />
        </label>
        <button type="submit" disabled={!description.trim() && !url.trim()}>
          Add
        </button>
      </form>
    </div>
  );
}

function Preferences({ page, run }: SectionProps) {
  const [contact, setContact] = useState<
    "" | (typeof contactOptions)[number]["value"]
  >(page.contactPreference ?? "");
  const [start, setStart] = useState(page.quietHoursStart);
  const [end, setEnd] = useState(page.quietHoursEnd);

  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(
      api.me.preferences.$patch({
        json: {
          ...(contact ? { contactPreference: contact } : {}),
          quietHoursStart: start,
          quietHoursEnd: end,
        },
      }),
      "Saved. Santa will reach you that way.",
    );
  };

  return (
    <form className="card stack" onSubmit={save}>
      <h2>How Santa reaches you</h2>
      <fieldset className="stack">
        <legend className="hint">Contact method</legend>
        {contactOptions.map((option) => (
          <label key={option.value} className="choice">
            <input
              type="radio"
              name="contact"
              value={option.value}
              checked={contact === option.value}
              onChange={() => setContact(option.value)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <label>
          Quiet from
          <input
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
          />
        </label>
        <label>
          until
          <input
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
          />
        </label>
      </div>
      <p className="hint">
        Santa never calls or texts during your quiet hours.
      </p>
      <button type="submit">Save</button>
    </form>
  );
}
