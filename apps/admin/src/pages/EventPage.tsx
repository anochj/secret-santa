import { ArrowLeft, CircleAlert, Plus, Send } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { CastLineup, Character, Present } from "@/components/character";
import { ConfirmButton, ConfirmDialog } from "@/components/confirm-button";
import {
  Card,
  Chip,
  Fields,
  Hero,
  Hint,
  Inset,
  List,
  ListRow,
  Page,
  Section,
} from "@/components/layout";
import { notify, StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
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
import { characterFor } from "../characters";
import { formatPhone, sleepsUntil } from "../format";
import { useTitle } from "../use-title";

type Props = { eventId: number; me: Me };

/** Toronto `YYYY-MM-DD` for a stored UTC instant, for date inputs. */
function torontoDay(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
  }).format(new Date(iso));
}

export function EventPage({ eventId, me }: Props) {
  const [view, setView] = useState<EventView | null>(null);
  const [missing, setMissing] = useState(false);
  useTitle(view?.event.name ?? "Workshops");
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
    notify(outcome, success);
    await load();
    return outcome.ok;
  };

  if (missing || !view)
    return (
      <Page>
        <p className="text-muted-foreground">
          {missing ? "Event not found." : "Loading…"}
        </p>
      </Page>
    );
  const { event } = view;
  const setupOpen = event.status === "draft" || event.status === "paired";

  return (
    <Page>
      <a
        href="#/"
        className="-mb-4 flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground no-underline hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All workshops
      </a>
      <EventHero view={view} run={run} param={param} />
      <AtAGlance view={view} />
      <Steps view={view} />
      {event.status === "active" && (
        <Announce
          key={draft?.key ?? 0}
          view={view}
          run={run}
          param={param}
          draft={draft?.text ?? ""}
        />
      )}
      <NiceList view={view} run={run} param={param} setupOpen={setupOpen} />
      <NaughtyPairs view={view} run={run} param={param} setupOpen={setupOpen} />
      <Details
        view={view}
        run={run}
        param={param}
        onChanged={(text) => setDraft({ text, key: Date.now() })}
      />
      <Organizers view={view} run={run} param={param} canAdd={me.superadmin} />
      <section className="flex flex-wrap items-center gap-[18px] rounded-3xl bg-muted px-6 py-5">
        <Character name="gingerbread" size={56} />
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-0.5">
          <h2 className="text-base font-bold">Milk and cookies for Santa</h2>
          <Hint>
            Santa never tells anyone who has who. Not you, not the other head
            elves, and not even if someone asks very nicely.
          </Hint>
        </div>
      </section>
    </Page>
  );
}

type SectionProps = {
  view: EventView;
  run: (request: Promise<Sendable>, success: string) => Promise<boolean>;
  param: { eventId: string };
};

/** The night-sky hero: where the event stands and its next step. */
function EventHero({ view, run, param }: SectionProps) {
  const { event } = view;
  const { status } = event;
  const endpoints = api.events[":eventId"];
  const suffix = {
    draft: "make the list, then shake the hat",
    paired: "ready to start",
    active: "Santa is calling",
    archived: "all wrapped up",
  }[status];
  const story = {
    draft:
      "Add everyone and any naughty pairs, then shake the hat to pair people up. Nobody hears a pairing until you send the sleigh.",
    paired: `${view.pairedCount} people are paired, and nobody knows who they have, not even you. Shake the hat again as often as you like until you send the sleigh. Adding or removing people, or changing naughty pairs, clears the pairing.`,
    active:
      "The sleigh is out. Santa is calling everyone by name to tell them who they're buying for, then keeps in touch until gift day.",
    archived:
      "This workshop is archived. Santa has stopped contacting everyone in it.",
  }[status];

  return (
    <Hero art={<CastLineup />}>
      <StatusBadge status={status} onDark suffix={suffix} />
      <h1 className="font-display text-[44px] leading-none font-bold sm:text-[64px]">
        {event.name}
      </h1>
      <p className="max-w-[46ch] text-base text-hero-muted">{story}</p>
      {status !== "archived" && (
        <div className="mt-1.5 flex flex-wrap gap-2.5">
          {status === "draft" && (
            <Button
              type="button"
              size="lg"
              variant="hero"
              onClick={() =>
                run(endpoints.pair.$post({ param }), "Paired everyone.")
              }
            >
              Shake the hat
            </Button>
          )}
          {status === "paired" && (
            <>
              <ConfirmButton
                size="lg"
                variant="hero"
                title="Send the sleigh?"
                description="Santa starts calling everyone and tells them who they're buying for. Pairings lock and can't be shaken up again."
                confirmLabel="Start the event"
                onConfirm={() =>
                  run(
                    endpoints.start.$post({ param }),
                    "Started. Santa will begin calling.",
                  )
                }
              >
                Send the sleigh
              </ConfirmButton>
              <Button
                type="button"
                size="lg"
                variant="hero-outline"
                onClick={() =>
                  run(endpoints.pair.$post({ param }), "Paired everyone again.")
                }
              >
                Shake the hat again
              </Button>
            </>
          )}
          <ConfirmButton
            size="lg"
            variant="hero-outline"
            className="text-hero-muted"
            title="Archive this workshop?"
            description="Santa stops contacting everyone in it."
            confirmLabel="Archive"
            onConfirm={() =>
              run(endpoints.archive.$post({ param }), "Archived.")
            }
          >
            Archive
          </ConfirmButton>
        </div>
      )}
    </Hero>
  );
}

function AtAGlance({ view }: { view: EventView }) {
  const { event } = view;
  const sleeps = sleepsUntil(event.eventDate, new Date());
  const wishes = view.participants.reduce((n, p) => n + p.wishlistCount, 0);
  const tile = "flex flex-col gap-1 rounded-2xl border p-[18px]";
  const number = "text-3xl font-bold tracking-tight tabular-nums";
  return (
    <section
      aria-label="At a glance"
      className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
    >
      <div className={`${tile} border-[1.5px] border-foreground`}>
        <span className="text-[13px] text-subtle">
          Sleeps until the exchange
        </span>
        <span className="font-display text-[44px] leading-[1.05] font-bold">
          {sleeps ?? "?"}
        </span>
      </div>
      <div className={tile}>
        <span className="text-[13px] text-subtle">On the Nice List</span>
        <span className={number}>{view.participants.length}</span>
      </div>
      <div className={tile}>
        <span className="text-[13px] text-subtle">Wishes in stockings</span>
        <span className={number}>{wishes}</span>
      </div>
      <div className={tile}>
        <span className="text-[13px] text-subtle">Budget per elf</span>
        <span className={number}>
          {event.budgetCents === null ? (
            <span className="text-xl text-subtle">Not set</span>
          ) : (
            `$${event.budgetCents / 100}`
          )}
        </span>
      </div>
    </section>
  );
}

function Steps({ view }: { view: EventView }) {
  const { status } = view.event;
  const count = view.participants.length;
  const paired = status !== "draft";
  const started = status === "active" || status === "archived";
  const steps = [
    {
      character: <Character name="elf" size={44} />,
      title: "1. Gather the elves",
      body: `Add everyone by phone number. ${count} on the list.`,
      done: count >= 3,
      next: !paired && count < 3,
    },
    {
      character: <Character name="penguin" size={44} />,
      title: "2. Mark the naughty pairs",
      body: `Couples who shouldn't get each other. ${view.exclusions.length} so far, and it's optional.`,
      done: paired || view.exclusions.length > 0,
      next: false,
    },
    {
      character: <Present size={44} />,
      title: "3. Shake the hat",
      body: paired
        ? "Everyone is paired. Nobody knows yet, not even you."
        : "Pair everyone up. You can shake again until you start.",
      done: paired,
      next: !paired && count >= 3,
    },
    {
      character: <Character name="santa" size={44} />,
      title: "4. Send the sleigh",
      body: started
        ? "Santa is calling everyone and keeping in touch until gift day."
        : "Santa calls everyone and reveals their person. Pairings lock.",
      done: started,
      next: status === "paired",
    },
  ];
  return (
    <Section title="How the magic happens">
      <ol className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <li key={step.title}>
            <Card strong={step.next} className="h-full">
              <div className="flex items-center justify-between">
                {step.character}
                {step.done ? (
                  <Chip tone="done">Done</Chip>
                ) : step.next ? (
                  <Chip tone="next">Up next</Chip>
                ) : null}
              </div>
              <h3 className="text-base font-bold">{step.title}</h3>
              <p className="text-muted-foreground">{step.body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </Section>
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
  const [confirming, setConfirming] = useState(false);
  const who =
    to === ""
      ? "everyone"
      : (view.participants.find((p) => String(p.id) === to)?.name ?? "them");
  const sendIt = () =>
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
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setConfirming(true);
  };
  return (
    <Section
      title="Letters from Santa"
      hint="Santa texts it from his own number exactly as you write it, so say it's from you. It's one-way: replies reach Santa, who can't pass them on to you."
    >
      <Inset onSubmit={submit}>
        <Fields>
          <Label>
            To
            <NativeSelect value={to} onChange={(e) => setTo(e.target.value)}>
              <NativeSelectOption value="">Everyone</NativeSelectOption>
              {view.participants.map((p) => (
                <NativeSelectOption key={p.id} value={String(p.id)}>
                  {p.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
          <Label className="col-span-full">
            Message
            <Textarea
              rows={3}
              maxLength={600}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </Label>
        </Fields>
        <div>
          <Button type="submit" disabled={!body.trim()}>
            <Send />
            Send the letter
          </Button>
        </div>
      </Inset>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Text this to ${who}, word for word?`}
        description={<span className="whitespace-pre-wrap">{body.trim()}</span>}
        confirmLabel="Send"
        onConfirm={sendIt}
      />
    </Section>
  );
}

const contactLabels = {
  call: "Calls",
  sms: "Texts",
  important_only: "Texts, calls if important",
} as const;

/** Whether Santa's welcome call got through, once the event has started. */
function WelcomeChip({ p, started }: { p: Participant; started: boolean }) {
  if (p.onboarded && p.welcomedByText)
    return <Chip tone="warn">Welcomed by text</Chip>;
  if (p.onboarded) return <Chip tone="done">Knows their person</Chip>;
  if (p.welcomeStatus === "exhausted")
    return <Chip tone="bad">Couldn't reach them</Chip>;
  if (p.welcomeAttempts > 0)
    return <Chip tone="warn">Calling · {p.welcomeAttempts} tries</Chip>;
  return started ? <Chip>Not called yet</Chip> : null;
}

function NiceList({
  view,
  run,
  param,
  setupOpen,
}: SectionProps & { setupOpen: boolean }) {
  const [editing, setEditing] = useState<number | null>(null);
  const started =
    view.event.status === "active" || view.event.status === "archived";
  const showWishlists = view.participants.some((p) => p.wishlist !== null);

  const remove = (p: Participant) =>
    run(
      api.events[":eventId"].participants[":participantId"].$delete({
        param: { ...param, participantId: String(p.id) },
      }),
      `Removed ${p.name}.`,
    );

  return (
    <Section
      title="The Nice List"
      count={view.participants.length}
      hint="Everyone in this workshop."
    >
      {view.participants.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-input px-6 py-10 text-center">
          <Character name="snowman" size={56} />
          <p className="font-semibold">The list is empty.</p>
          <Hint>Add the first person below.</Hint>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {view.participants.map((p) =>
            editing === p.id ? (
              <li key={p.id} className="col-span-full">
                <EditForm
                  participant={p}
                  param={param}
                  run={run}
                  done={() => setEditing(null)}
                />
              </li>
            ) : (
              <li key={p.id}>
                <Card className="h-full">
                  <div className="flex items-center gap-3">
                    <Character name={characterFor(p.id)} size={48} />
                    <div className="flex min-w-0 flex-col">
                      <span className="font-bold">{p.name}</span>
                      <span className="text-[12.5px] text-subtle tabular-nums">
                        {formatPhone(p.phone)}
                      </span>
                      {p.pronunciation && (
                        <span className="text-[12.5px] text-subtle">
                          says "{p.pronunciation}"
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Chip>
                      {p.contactPreference
                        ? contactLabels[p.contactPreference]
                        : "Santa will ask"}
                    </Chip>
                    {p.language === "ta" && <Chip>Tamil calls</Chip>}
                    {p.wishlistCount > 0 ? (
                      <Chip tone="wish">
                        {p.wishlistCount} wish
                        {p.wishlistCount === 1 ? "" : "es"}
                      </Chip>
                    ) : (
                      <Chip tone="empty">Empty stocking</Chip>
                    )}
                    <WelcomeChip p={p} started={started} />
                  </div>
                  {showWishlists && p.wishlist && p.wishlist.length > 0 && (
                    <ul className="flex flex-col gap-0.5 text-[13px] text-muted-foreground">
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
                  {p.attention.length > 0 && (
                    <p className="flex items-start gap-1.5 text-[13px] font-semibold text-destructive">
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        Needs attention, please reach out:{" "}
                        {p.attention.join("; ")}
                      </span>
                    </p>
                  )}
                  {p.problem && (
                    <p className="text-[13px] font-semibold text-destructive">
                      {p.problem}
                    </p>
                  )}
                  <div className="-mb-1 mt-auto flex gap-0.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="text"
                      onClick={() => setEditing(p.id)}
                    >
                      Edit
                    </Button>
                    {setupOpen && (
                      <ConfirmButton
                        size="sm"
                        variant="text-destructive"
                        title={`Remove ${p.name}?`}
                        description="Their wishlist and messages are deleted."
                        confirmLabel="Remove"
                        onConfirm={() => remove(p)}
                      >
                        Remove
                      </ConfirmButton>
                    )}
                  </div>
                </Card>
              </li>
            ),
          )}
        </ul>
      )}
      {setupOpen ? (
        <>
          <AddParticipant run={run} param={param} />
          <PasteList run={run} param={param} />
        </>
      ) : (
        <Hint>The event has started, so the list is locked.</Hint>
      )}
    </Section>
  );
}

function EditForm({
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
  const shownPhone = formatPhone(participant.phone);
  const [phone, setPhone] = useState(shownPhone);
  const [pronunciation, setPronunciation] = useState(
    participant.pronunciation ?? "",
  );
  const [language, setLanguage] = useState(participant.language);
  const [contact, setContact] = useState<
    "" | "call" | "sms" | "important_only"
  >(participant.contactPreference ?? "");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.events[":eventId"].participants[":participantId"].$patch({
        param: { ...param, participantId: String(participant.id) },
        json: {
          name,
          // Only when edited, so a stale page can't put back an old number.
          ...(phone !== shownPhone ? { phone } : {}),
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
    <Inset onSubmit={save}>
      <div className="flex items-center gap-3">
        <Character name={characterFor(participant.id)} size={40} />
        <h3 className="font-bold">
          Edit {participant.name}{" "}
          <span className="font-normal text-muted-foreground tabular-nums">
            {formatPhone(participant.phone)}
          </span>
        </h3>
      </div>
      <Fields>
        <Label>
          Name
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </Label>
        <Label>
          Phone
          <Input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </Label>
        <Label>
          Says it like (optional)
          <Input
            value={pronunciation}
            onChange={(e) => setPronunciation(e.target.value)}
          />
        </Label>
        <Label>
          Language on calls
          <NativeSelect
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "ta")}
          >
            <NativeSelectOption value="en">English</NativeSelectOption>
            <NativeSelectOption value="ta">Tamil (Eelam)</NativeSelectOption>
          </NativeSelect>
        </Label>
        <Label>
          Contact method
          <ContactSelect value={contact} onChange={setContact} />
        </Label>
      </Fields>
      <div className="flex gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="text" onClick={done}>
          Cancel
        </Button>
      </div>
    </Inset>
  );
}

function ContactSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: "" | "call" | "sms" | "important_only") => void;
}) {
  return (
    <NativeSelect
      value={value}
      onChange={(e) =>
        onChange(e.target.value as "" | "call" | "sms" | "important_only")
      }
    >
      <NativeSelectOption value="">Let them choose</NativeSelectOption>
      <NativeSelectOption value="call">Calls</NativeSelectOption>
      <NativeSelectOption value="sms">Texts</NativeSelectOption>
      <NativeSelectOption value="important_only">
        Texts, calls if important
      </NativeSelectOption>
    </NativeSelect>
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
      "Added to the list.",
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
    <Inset onSubmit={add}>
      <div className="flex flex-col gap-1">
        <h3 className="font-bold">Add someone to the list</h3>
        <Hint>
          If Santa already knows the number, the name and language on file are
          kept and you can edit them after.
        </Hint>
      </div>
      <Fields>
        <Label>
          Phone
          <Input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </Label>
        <Label>
          Name (new numbers)
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Label>
        <Label>
          Says it like (optional)
          <Input
            value={pronunciation}
            onChange={(e) => setPronunciation(e.target.value)}
          />
        </Label>
        <Label>
          Language on calls
          <NativeSelect
            value={language}
            onChange={(e) => setLanguage(e.target.value as "en" | "ta")}
          >
            <NativeSelectOption value="en">English</NativeSelectOption>
            <NativeSelectOption value="ta">Tamil (Eelam)</NativeSelectOption>
          </NativeSelect>
        </Label>
        <Label>
          Contact method
          <ContactSelect value={contact} onChange={setContact} />
        </Label>
      </Fields>
      <div>
        <Button type="submit">
          <Plus />
          Add to the list
        </Button>
      </div>
    </Inset>
  );
}

/** Several people at once, one `Name, phone` per line. */
function PasteList({ run, param }: Omit<SectionProps, "view">) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");

  if (!open) {
    return (
      <div>
        <Button type="button" variant="text" onClick={() => setOpen(true)}>
          Paste a list instead
        </Button>
      </div>
    );
  }

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await run(
      api.events[":eventId"].participants.bulk.$post({
        param,
        json: { text },
      }),
      "Added everyone to the list.",
    );
    if (ok) {
      setText("");
      setOpen(false);
    }
  };

  return (
    <Inset onSubmit={add}>
      <div className="flex flex-col gap-1">
        <h3 className="font-bold">Paste a list</h3>
        <Hint>
          One person per line, as Name, phone. Rows copied from a spreadsheet
          work too. If any line has a problem, nobody is added and you'll see
          which line. Set languages and contact methods with Edit after.
        </Hint>
      </div>
      <Label>
        People
        <Textarea
          rows={6}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"Priya Raman, 416 555 0101\nRaj Kumar, 647 555 0102"}
          required
        />
      </Label>
      <div className="flex gap-2">
        <Button type="submit">
          <Plus />
          Add everyone
        </Button>
        <Button type="button" variant="text" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </Inset>
  );
}

function NaughtyPairs({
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
    <NativeSelectOption key={p.id} value={p.id}>
      {p.name}
    </NativeSelectOption>
  ));

  return (
    <Section
      title="Naughty pairs"
      count={view.exclusions.length}
      hint="Pairs who shouldn't get each other, in either direction (couples, for example)."
    >
      {view.exclusions.length === 0 ? (
        <Hint>None.</Hint>
      ) : (
        <List>
          {view.exclusions.map((x) => (
            <ListRow key={x.id}>
              <span className="flex items-center" aria-hidden="true">
                <Character name={characterFor(x.aId)} size={28} />
                <Character
                  name={characterFor(x.bId)}
                  size={28}
                  className="-ml-2"
                />
              </span>
              <span className="flex-1">
                {nameOf(x.aId)} and {nameOf(x.bId)}
              </span>
              {setupOpen && (
                <Button
                  type="button"
                  size="sm"
                  variant="text-destructive"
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
                </Button>
              )}
            </ListRow>
          ))}
        </List>
      )}
      {setupOpen && view.participants.length >= 2 && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-2.5">
          <NativeSelect
            value={a}
            onChange={(e) => setA(e.target.value)}
            required
            aria-label="First person"
            className="flex-1 basis-44"
          >
            <NativeSelectOption value="">Pick someone</NativeSelectOption>
            {options}
          </NativeSelect>
          <span className="text-sm text-subtle">and</span>
          <NativeSelect
            value={b}
            onChange={(e) => setB(e.target.value)}
            required
            aria-label="Second person"
            className="flex-1 basis-44"
          >
            <NativeSelectOption value="">Pick someone</NativeSelectOption>
            {options}
          </NativeSelect>
          <Button type="submit" variant="outline">
            Keep them apart
          </Button>
        </form>
      )}
    </Section>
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
    <Section
      title="Event details"
      hint={`Everything is optional and can change up to the last minute. Santa says "not decided yet" for blanks.`}
    >
      <form
        className="flex flex-col gap-3.5 rounded-2xl border p-[18px]"
        onSubmit={save}
      >
        <Fields>
          <Label>
            Name
            <Input value={form.name} onChange={set("name")} required />
          </Label>
          <Label>
            Event date
            <Input
              type="date"
              value={form.eventDate}
              onChange={set("eventDate")}
            />
          </Label>
          <Label>
            Gift deadline
            <Input
              type="date"
              value={form.giftDeadline}
              onChange={set("giftDeadline")}
            />
          </Label>
          <Label>
            Location
            <Input value={form.location} onChange={set("location")} />
          </Label>
          <Label>
            Budget ($)
            <Input
              type="number"
              min="0"
              value={form.budget}
              onChange={set("budget")}
            />
          </Label>
          <Label>
            Theme
            <Input value={form.theme} onChange={set("theme")} />
          </Label>
          <Label className="col-span-full">
            Notes for Santa
            <Textarea rows={3} value={form.notes} onChange={set("notes")} />
          </Label>
        </Fields>
        <div>
          <Button
            type="submit"
            variant="outline"
            disabled={view.event.status === "archived"}
          >
            Save details
          </Button>
        </div>
      </form>
    </Section>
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
    <Section
      title="Head elves"
      count={view.organizers.length}
      hint="The organizers who run this workshop."
    >
      {view.organizers.length === 0 ? (
        <Hint>None yet.</Hint>
      ) : (
        <List>
          {view.organizers.map((o, i) => (
            <ListRow key={o.phone}>
              <Character name={characterFor(i + 2)} size={28} />
              <span className="flex-1 font-semibold">{o.name}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatPhone(o.phone)}
              </span>
            </ListRow>
          ))}
        </List>
      )}
      {canAdd && (
        <form onSubmit={add} className="flex flex-wrap gap-2.5">
          <Input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone"
            aria-label="Phone"
            required
            className="flex-1 basis-44"
          />
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name (new numbers)"
            aria-label="Name (new numbers)"
            className="flex-1 basis-44"
          />
          <Button type="submit" variant="outline">
            Add organizer
          </Button>
        </form>
      )}
    </Section>
  );
}
