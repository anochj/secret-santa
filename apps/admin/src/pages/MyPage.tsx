import { Gift, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Character } from "@/components/character";
import {
  Hero,
  Hint,
  Inset,
  List,
  ListRow,
  Page,
  Section,
} from "@/components/layout";
import { notify } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { api, type MyPageData, type Sendable, send } from "../api";
import { sleepsUntil } from "../format";
import { useTitle } from "../use-title";

const contactOptions = [
  { value: "call", label: "Phone calls" },
  { value: "sms", label: "Text messages" },
  {
    value: "important_only",
    label: "Texts, and calls only when it's important",
  },
] as const;

function day(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "America/Toronto",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

/** A participant's own page: their event, preferences and wishlist, and their recipient once Santa reveals it. */
export function MyPage() {
  useTitle("My stocking");
  const [page, setPage] = useState<MyPageData | null>(null);

  const load = useCallback(async () => {
    const res = await api.me.$get();
    if (res.ok) setPage(await res.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (request: Promise<Sendable>, success: string) => {
    const outcome = await send(request);
    notify(outcome, success);
    await load();
    return outcome.ok;
  };

  if (!page)
    return (
      <Page narrow>
        <p className="text-muted-foreground">Loading…</p>
      </Page>
    );
  const { event } = page;
  const sleeps = sleepsUntil(event.eventDate, new Date());
  const unset = <span className="text-subtle">Not decided yet</span>;
  const facts = [
    {
      label: "Exchange",
      value: event.eventDate ? day(event.eventDate) : unset,
    },
    {
      label: "Gifts due",
      value: event.giftDeadline ? day(event.giftDeadline) : unset,
    },
    { label: "Where", value: event.location ?? unset },
    {
      label: "Budget",
      value: event.budgetCents === null ? unset : `$${event.budgetCents / 100}`,
    },
    ...(event.theme ? [{ label: "Theme", value: event.theme }] : []),
  ];

  return (
    <Page narrow>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl leading-tight font-bold">Hi {page.name}</h1>
        {sleeps !== null && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-3 py-1 text-[13px] font-semibold text-background">
            <span className="tabular-nums">{sleeps}</span> sleeps to go
          </span>
        )}
      </div>

      {page.recipient ? (
        <Hero>
          <span className="text-xs font-semibold tracking-[0.08em] text-hero-muted uppercase">
            You're Secret Santa to
          </span>
          <div className="flex items-center gap-3.5">
            <Character name="elf" size={56} />
            <span className="font-display text-[44px] leading-none font-bold">
              {page.recipient.name}
            </span>
          </div>
          {page.recipient.wishlist.length === 0 ? (
            <p className="text-hero-muted">
              Their wishlist is empty so far. Ask Santa to pass them a question!
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {page.recipient.wishlist.map((item) => (
                <li
                  key={`${item.description}|${item.url ?? ""}`}
                  className="flex items-center gap-2.5 rounded-xl bg-[#1c1c1c] px-3.5 py-2.5"
                >
                  <Gift className="size-4 shrink-0 text-[#F87171]" />
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-hero-foreground underline"
                    >
                      {item.description}
                    </a>
                  ) : (
                    item.description
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-[13px] text-hero-muted">
            Want to ask them something? Text or call Santa and he'll pass it on
            anonymously.
          </p>
        </Hero>
      ) : (
        <Hero
          art={
            <div className="flex items-end" aria-hidden="true">
              <Character name="reindeer" size={72} className="-mr-3 mb-2" />
              <Character name="santa" size={100} className="relative z-10" />
              <Character name="elf" size={76} className="-ml-3 mb-1.5" />
            </div>
          }
        >
          <span className="text-xs font-semibold tracking-[0.08em] text-hero-muted uppercase">
            Who you're buying for
          </span>
          <p className="font-display text-[36px] leading-tight font-bold">
            It's still a secret
          </p>
          <p className="text-hero-muted">
            Santa hasn't revealed pairings yet. He'll call you when he does.
          </p>
        </Hero>
      )}

      <Section title={event.name}>
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">
          {facts.map((f) => (
            <div
              key={f.label}
              className="flex flex-col gap-0.5 rounded-2xl border px-3.5 py-3"
            >
              <dt className="text-xs text-subtle">{f.label}</dt>
              <dd className="font-semibold">{f.value}</dd>
            </div>
          ))}
        </dl>
        {event.notes && <p>{event.notes}</p>}
      </Section>

      <Wishlist page={page} run={run} />
      <Preferences page={page} run={run} />
    </Page>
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
    <Section
      title="My stocking"
      count={page.wishlist.length}
      hint="Your wishlist. Your Secret Santa sees it, but not who you are to them."
    >
      {page.wishlist.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-input px-4 py-4">
          <Character name="penguin" size={40} />
          <Hint>
            Nothing yet. Add a few ideas so your Secret Santa has something to
            go on.
          </Hint>
        </div>
      ) : (
        <List>
          {page.wishlist.map((item) => (
            <ListRow key={item.id}>
              <span className="min-w-0 flex-1">
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.description}
                  </a>
                ) : (
                  item.description
                )}
              </span>
              <Button
                type="button"
                size="sm"
                variant="text-destructive"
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
              </Button>
            </ListRow>
          ))}
        </List>
      )}
      <Inset onSubmit={add}>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 min-[460px]:grid-cols-[1.3fr_1fr]">
          <Label>
            What would you like?
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A blue wool scarf"
            />
          </Label>
          <Label>
            Link (optional)
            <Input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </Label>
        </div>
        <div>
          <Button type="submit" disabled={!description.trim() && !url.trim()}>
            <Plus />
            Add a wish
          </Button>
        </div>
      </Inset>
    </Section>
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
    <Section title="How Santa reaches you">
      <form
        className="flex flex-col gap-3.5 rounded-2xl border p-[18px]"
        onSubmit={save}
      >
        <div className="flex items-start gap-3">
          <Character name="santa" size={40} />
          <Hint className="pt-2.5">
            Santa never calls or texts during your quiet hours.
          </Hint>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-[13px] font-semibold text-muted-foreground">
            Contact method
          </legend>
          <RadioGroup
            value={contact}
            onValueChange={(value) =>
              setContact(value as (typeof contactOptions)[number]["value"])
            }
            name="contact"
          >
            {contactOptions.map((option) => (
              <label
                key={option.value}
                htmlFor={`contact-${option.value}`}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-input px-3.5 py-3 text-[15px] transition-colors hover:border-foreground has-data-checked:border-foreground has-data-checked:bg-muted"
              >
                <RadioGroupItem
                  id={`contact-${option.value}`}
                  value={option.value}
                />
                {option.label}
              </label>
            ))}
          </RadioGroup>
        </fieldset>
        <div className="grid max-w-[420px] grid-cols-2 gap-4">
          <Label>
            Quiet from
            <Input
              type="time"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
          </Label>
          <Label>
            until
            <Input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </Label>
        </div>
        <div>
          <Button type="submit" variant="outline">
            Save
          </Button>
        </div>
      </form>
    </Section>
  );
}
