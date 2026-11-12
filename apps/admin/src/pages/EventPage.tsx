import { type FormEvent, useCallback, useEffect, useState } from "react";
import { announcementDraft, type DetailsForm } from "../announcement-draft";
import {
  api,
  type EventView,
  type Me,
  type Outcome,
  type Participant,
  type Sendable,
  send,
} from "../api";

type Props = { eventId: number; me: Me };

/** Toronto `YYYY-MM-DD` for a stored UTC instant, for date inputs. */
function torontoDay(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
  }).format(new Date(iso));
}

function when(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-CA", {
    timeZone: "America/Toronto",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function EventPage({ eventId, me }: Props) {
  const [view, setView] = useState<EventView | null>(null);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const param = { eventId: String(eventId) };
  // What changed in the details, offered as an announcement once started.
  const [draft, setDraft] = useState<{ text: string; key: number } | null>(
    null,
  );

  const load = useCallback(async () => {
    const res = await api.events[":eventId"].$get({
      param: { eventId: String(eventId) },
    });
    if (res.ok) setView(await res.json());
    else setMissing(true);
  }, [eventId]);
  useEffect(() => {
    void load();
  }, [load]);

  /** Runs a mutation, shows its result, and reloads the page's data. */
  const run = async (request: Promise<Sendable>, success: string) => {
    const outcome: Outcome = await send(request);
    setMessage(
      outcome.ok
        ? { ok: true, text: success }
        : { ok: false, text: outcome.message },
    );
    await load();
    return outcome.ok;
  };

  if (missing) return <p>Event not found.</p>;
  if (!view) return <p>Loading…</p>;
  const { event } = view;
  const setupOpen = event.status === "draft" || event.status === "paired";

  return (
    <section className="stack">
      <p>
        <a href="#/">← Events</a>
      </p>
      <h1>
        {event.name}{" "}
        <span className={`badge ${event.status}`}>{event.status}</span>
      </h1>
      {message && (
        <p className={message.ok ? "notice" : "error"} role="status">
          {message.text}
        </p>
      )}

      <Actions view={view} run={run} param={param} />
      {event.status === "active" && (
        <Announce
          key={draft?.key ?? 0}
          view={view}
          run={run}
          param={param}
          draft={draft?.text ?? ""}
        />
      )}
      <Details
        view={view}
        run={run}
        param={param}
        onChanged={(text) => setDraft({ text, key: Date.now() })}
      />
      <Participants view={view} run={run} param={param} setupOpen={setupOpen} />
      <Exclusions view={view} run={run} param={param} setupOpen={setupOpen} />
      <Organizers view={view} run={run} param={param} canAdd={me.superadmin} />
    </section>
  );
}

type SectionProps = {
  view: EventView;
  run: (request: Promise<Sendable>, success: string) => Promise<boolean>;
  param: { eventId: string };
};

function Actions({ view, run, param }: SectionProps) {
  const { status } = view.event;
  const endpoints = api.events[":eventId"];
  return (
    <div className="card">
      <h2>Pairing and Start</h2>
      {status === "draft" && (
        <p>
          Add everyone and any exclusions, then run pairing. Nobody hears a
          pairing until you press Start.
        </p>
      )}
      {status === "paired" && (
        <p>
          {view.pairedCount} people are paired. You can re-run pairing until you
          press Start. Adding or removing people, or changing exclusions, clears
          the pairing.
        </p>
      )}
      {status === "active" && <p>Started. Santa is calling everyone.</p>}
      {status === "archived" && <p>This event is archived.</p>}
      <div className="row">
        {(status === "draft" || status === "paired") && (
          <button
            type="button"
            onClick={() =>
              run(endpoints.pair.$post({ param }), "Paired everyone.")
            }
          >
            {status === "paired" ? "Re-run pairing" : "Run pairing"}
          </button>
        )}
        {status === "paired" && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (
                window.confirm(
                  "Start the event? Santa will start calling everyone, and pairings are locked.",
                )
              ) {
                void run(
                  endpoints.start.$post({ param }),
                  "Started. Santa will begin calling.",
                );
              }
            }}
          >
            Start
          </button>
        )}
        {status !== "archived" && (
          <button
            type="button"
            className="danger"
            onClick={() => {
              if (
                window.confirm(
                  "Archive this event? Santa stops contacting everyone in it.",
                )
              ) {
                void run(endpoints.archive.$post({ param }), "Archived.");
              }
            }}
          >
            Archive
          </button>
        )}
      </div>
    </div>
  );
}

function Announce({
  view,
  run,
  param,
  draft,
}: SectionProps & { draft: string }) {
  const [body, setBody] = useState(draft);
  const [to, setTo] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const who =
      to === ""
        ? "everyone"
        : (view.participants.find((p) => String(p.id) === to)?.name ?? "them");
    if (!window.confirm(`Text this to ${who}, word for word?`)) return;
    void run(
      api.events[":eventId"].announcements.$post({
        param,
        json: {
          body: body.trim(),
          participantId: to === "" ? null : Number(to),
        },
      }),
      "Announcement sent. Anyone in their quiet hours gets it when those end.",
    ).then((ok) => {
      if (ok) setBody("");
    });
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Announcement</h2>
      <p className="hint">
        Santa texts it from its own number exactly as you write it, so say it's
        from you. It's one-way: replies reach Santa, who can't pass them on to
        you.
      </p>
      <label>
        To
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Everyone</option>
          {view.participants.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Message
        <textarea
          rows={3}
          maxLength={600}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
        />
      </label>
      <button type="submit" disabled={!body.trim()}>
        Send announcement
      </button>
    </form>
  );
}

function Details({
  view,
  run,
  param,
  onChanged,
}: SectionProps & { onChanged: (draft: string) => void }) {
  const { event } = view;
  const [form, setForm] = useState<DetailsForm>(() => ({
    name: event.name,
    eventDate: torontoDay(event.eventDate),
    giftDeadline: torontoDay(event.giftDeadline),
    location: event.location ?? "",
    budget: event.budgetCents === null ? "" : String(event.budgetCents / 100),
    theme: event.theme ?? "",
    notes: event.notes ?? "",
  }));
  const [saved, setSaved] = useState(form);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  const save = (e: FormEvent) => {
    e.preventDefault();
    const orNull = (value: string) => value.trim() || null;
    void run(
      api.events[":eventId"].$patch({
        param,
        json: {
          name: form.name.trim(),
          eventDate: orNull(form.eventDate),
          giftDeadline: orNull(form.giftDeadline),
          location: orNull(form.location),
          budgetDollars: form.budget.trim()
            ? Math.round(Number(form.budget))
            : null,
          theme: orNull(form.theme),
          notes: orNull(form.notes),
        },
      }),
      "Details saved.",
    ).then((ok) => {
      if (!ok) return;
      const draft = announcementDraft(saved, form);
      setSaved(form);
      if (draft && event.status === "active") onChanged(draft);
    });
  };

  return (
    <form className="card stack" onSubmit={save}>
      <h2>Details</h2>
      <p className="hint">
        Everything is optional and can change up to the last minute. Santa says
        "not decided yet" for blanks.
      </p>
      <div className="grid">
        <label>
          Name
          <input value={form.name} onChange={set("name")} required />
        </label>
        <label>
          Event date
          <input
            type="date"
            value={form.eventDate}
            onChange={set("eventDate")}
          />
        </label>
        <label>
          Gift deadline
          <input
            type="date"
            value={form.giftDeadline}
            onChange={set("giftDeadline")}
          />
        </label>
        <label>
          Location
          <input value={form.location} onChange={set("location")} />
        </label>
        <label>
          Budget ($)
          <input
            type="number"
            min="0"
            value={form.budget}
            onChange={set("budget")}
          />
        </label>
        <label>
          Theme
          <input value={form.theme} onChange={set("theme")} />
        </label>
      </div>
      <label>
        Notes for Santa
        <textarea rows={3} value={form.notes} onChange={set("notes")} />
      </label>
      <button type="submit" disabled={view.event.status === "archived"}>
        Save details
      </button>
    </form>
  );
}

const contactLabels = {
  call: "Calls",
  sms: "Texts",
  important_only: "Texts, calls if important",
} as const;

function Participants({
  view,
  run,
  param,
  setupOpen,
}: SectionProps & { setupOpen: boolean }) {
  const [editing, setEditing] = useState<number | null>(null);
  const showWishlists = view.participants.some((p) => p.wishlist !== null);
  return (
    <div className="card stack">
      <h2>Participants ({view.participants.length})</h2>
      {view.participants.length > 0 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Language</th>
                <th>Contact</th>
                <th>Welcomed</th>
                <th>Wishlist</th>
                <th>Last contact</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {view.participants.map((p) =>
                editing === p.id ? (
                  <EditRow
                    key={p.id}
                    participant={p}
                    param={param}
                    run={run}
                    done={() => setEditing(null)}
                  />
                ) : (
                  <tr key={p.id}>
                    <td>
                      {p.name}
                      {p.pronunciation && (
                        <div className="hint">says "{p.pronunciation}"</div>
                      )}
                      {p.attention.length > 0 && (
                        <div className="error small">
                          Needs attention, please reach out:{" "}
                          {p.attention.join("; ")}
                        </div>
                      )}
                    </td>
                    <td>{p.phone}</td>
                    <td>{p.language === "ta" ? "Tamil" : "English"}</td>
                    <td>
                      {p.contactPreference
                        ? contactLabels[p.contactPreference]
                        : "Not set"}
                    </td>
                    <td>
                      {p.onboarded
                        ? "Yes"
                        : p.welcomeStatus === "exhausted"
                          ? "Couldn't reach them"
                          : p.welcomeAttempts > 0
                            ? `Not yet (${p.welcomeAttempts} tries)`
                            : "Not yet"}
                      {p.problem && (
                        <div className="error small">{p.problem}</div>
                      )}
                    </td>
                    <td>
                      {p.wishlistCount} item{p.wishlistCount === 1 ? "" : "s"}
                      {showWishlists && p.wishlist && p.wishlist.length > 0 && (
                        <ul className="small">
                          {p.wishlist.map((item, i) => (
                            // biome-ignore lint/suspicious/noArrayIndexKey: read-only list
                            <li key={i}>
                              {item.url ? (
                                <a href={item.url}>{item.description}</a>
                              ) : (
                                item.description
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td>{when(p.lastContactAt)}</td>
                    <td className="actions">
                      <button
                        type="button"
                        className="link"
                        onClick={() => setEditing(p.id)}
                      >
                        Edit
                      </button>
                      {setupOpen && (
                        <button
                          type="button"
                          className="link danger"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Remove ${p.name}? Their wishlist and messages are deleted.`,
                              )
                            ) {
                              void run(
                                api.events[":eventId"].participants[
                                  ":participantId"
                                ].$delete({
                                  param: {
                                    ...param,
                                    participantId: String(p.id),
                                  },
                                }),
                                `Removed ${p.name}.`,
                              );
                            }
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
      {setupOpen ? (
        <AddParticipant run={run} param={param} />
      ) : (
        <p className="hint">The event has started, so the list is locked.</p>
      )}
    </div>
  );
}

function EditRow({
  participant,
  param,
  run,
  done,
}: {
  participant: Participant;
  param: { eventId: string };
  run: SectionProps["run"];
  done: () => void;
}) {
  const [name, setName] = useState(participant.name);
  const [pronunciation, setPronunciation] = useState(
    participant.pronunciation ?? "",
  );
  const [language, setLanguage] = useState(participant.language);
  const [contact, setContact] = useState<
    "" | "call" | "sms" | "important_only"
  >(participant.contactPreference ?? "");

  const save = async () => {
    const ok = await run(
      api.events[":eventId"].participants[":participantId"].$patch({
        param: { ...param, participantId: String(participant.id) },
        json: {
          name,
          pronunciation: pronunciation.trim() || null,
          language,
          contactPreference: contact === "" ? null : contact,
        },
      }),
      `Saved ${name}.`,
    );
    if (ok) done();
  };

  return (
    <tr className="editing">
      <td>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Name"
        />
        <input
          value={pronunciation}
          onChange={(e) => setPronunciation(e.target.value)}
          placeholder="Says it like…"
          aria-label="Pronunciation"
        />
      </td>
      <td>{participant.phone}</td>
      <td>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as "en" | "ta")}
          aria-label="Language"
        >
          <option value="en">English</option>
          <option value="ta">Tamil</option>
        </select>
      </td>
      <td>
        <ContactSelect value={contact} onChange={setContact} />
      </td>
      <td colSpan={3} />
      <td className="actions">
        <button type="button" onClick={save}>
          Save
        </button>
        <button type="button" className="link" onClick={done}>
          Cancel
        </button>
      </td>
    </tr>
  );
}

function ContactSelect({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (value: "" | "call" | "sms" | "important_only") => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) =>
        onChange(e.target.value as "" | "call" | "sms" | "important_only")
      }
      aria-label="Contact method"
    >
      <option value="">Let them choose</option>
      <option value="call">Calls</option>
      <option value="sms">Texts</option>
      <option value="important_only">Texts, calls if important</option>
    </select>
  );
}

function AddParticipant({ run, param }: Omit<SectionProps, "view">) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [pronunciation, setPronunciation] = useState("");
  const [language, setLanguage] = useState<"en" | "ta">("en");
  const [contact, setContact] = useState<
    "" | "call" | "sms" | "important_only"
  >("");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.events[":eventId"].participants.$post({
        param,
        json: {
          phone,
          name: name.trim() || undefined,
          pronunciation: pronunciation.trim() || null,
          language,
          contactPreference: contact === "" ? null : contact,
        },
      }),
      "Added.",
    );
    if (ok) {
      setPhone("");
      setName("");
      setPronunciation("");
      setLanguage("en");
      setContact("");
    }
  };

  return (
    <form onSubmit={add} className="stack">
      <h3>Add someone</h3>
      <p className="hint">
        If Santa already knows the number, the name and language on file are
        kept and you can edit them after.
      </p>
      <div className="grid">
        <label>
          Phone
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </label>
        <label>
          Name (new numbers)
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Says it like (optional)
          <input
            value={pronunciation}
            onChange={(e) => setPronunciation(e.target.value)}
          />
        </label>
        <label>
          Language on calls
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "ta")}
          >
            <option value="en">English</option>
            <option value="ta">Tamil (Eelam)</option>
          </select>
        </label>
        <label htmlFor="add-contact">
          Contact method
          <ContactSelect
            id="add-contact"
            value={contact}
            onChange={setContact}
          />
        </label>
      </div>
      <button type="submit">Add</button>
    </form>
  );
}

function Exclusions({
  view,
  run,
  param,
  setupOpen,
}: SectionProps & { setupOpen: boolean }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const nameOf = (id: number) =>
    view.participants.find((p) => p.id === id)?.name ?? "?";

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.events[":eventId"].exclusions.$post({
        param,
        json: { aId: Number(a), bId: Number(b) },
      }),
      "Exclusion added.",
    );
    if (ok) {
      setA("");
      setB("");
    }
  };

  const options = view.participants.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name}
    </option>
  ));

  return (
    <div className="card stack">
      <h2>Exclusions</h2>
      <p className="hint">
        Pairs who shouldn't get each other, in either direction (couples, for
        example).
      </p>
      {view.exclusions.length === 0 ? (
        <p>None.</p>
      ) : (
        <ul>
          {view.exclusions.map((x) => (
            <li key={x.id}>
              {nameOf(x.aId)} and {nameOf(x.bId)}{" "}
              {setupOpen && (
                <button
                  type="button"
                  className="link danger"
                  onClick={() =>
                    run(
                      api.events[":eventId"].exclusions[":exclusionId"].$delete(
                        {
                          param: { ...param, exclusionId: String(x.id) },
                        },
                      ),
                      "Exclusion removed.",
                    )
                  }
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {setupOpen && view.participants.length >= 2 && (
        <form onSubmit={add} className="row">
          <select
            value={a}
            onChange={(e) => setA(e.target.value)}
            required
            aria-label="First person"
          >
            <option value="">Pick someone</option>
            {options}
          </select>
          <span>and</span>
          <select
            value={b}
            onChange={(e) => setB(e.target.value)}
            required
            aria-label="Second person"
          >
            <option value="">Pick someone</option>
            {options}
          </select>
          <button type="submit">Add exclusion</button>
        </form>
      )}
    </div>
  );
}

function Organizers({
  view,
  run,
  param,
  canAdd,
}: SectionProps & { canAdd: boolean }) {
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.events[":eventId"].organizers.$post({
        param,
        json: { phone, name: name.trim() || undefined },
      }),
      "Organizer added.",
    );
    if (ok) {
      setPhone("");
      setName("");
    }
  };

  return (
    <div className="card stack">
      <h2>Organizers</h2>
      {view.organizers.length === 0 ? (
        <p>None yet.</p>
      ) : (
        <ul>
          {view.organizers.map((o) => (
            <li key={o.phone}>
              {o.name} ({o.phone})
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <form onSubmit={add} className="row">
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            required
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (new numbers)"
          />
          <button type="submit">Add organizer</button>
        </form>
      )}
    </div>
  );
}
