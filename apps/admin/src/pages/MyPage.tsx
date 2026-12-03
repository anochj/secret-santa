import {
  CalendarDays,
  DollarSign,
  Gift,
  type LucideIcon,
  MapPin,
  Plus,
  Star,
} from "lucide-react";
import {
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
} from "react";
import {
  Cover,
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
  const unset = <span className="text-subtle">Not decided yet</span>;
  return (
    <>
      <Cover />
      <Page narrow>
        <h1 className="text-[25px] leading-tight font-bold sm:text-3xl">
          Hi {page.name}
        </h1>

        <Section title={event.name}>
          <dl className="grid grid-cols-1 gap-x-5 gap-y-0.5 min-[460px]:grid-cols-[max-content_1fr] min-[460px]:gap-y-2.5">
            <Fact icon={CalendarDays} label="Date">
              {event.eventDate ? day(event.eventDate) : unset}
            </Fact>
            <Fact icon={Gift} label="Gift deadline">
              {event.giftDeadline ? day(event.giftDeadline) : unset}
            </Fact>
            <Fact icon={MapPin} label="Where">
              {event.location ?? unset}
            </Fact>
            <Fact icon={DollarSign} label="Budget">
              {event.budgetCents === null
                ? unset
                : `$${event.budgetCents / 100}`}
            </Fact>
            {event.theme && (
              <Fact icon={Star} label="Theme">
                {event.theme}
              </Fact>
            )}
          </dl>
          {event.notes && <p>{event.notes}</p>}
        </Section>

        <Section title="Who you're buying for">
          {page.recipient ? (
            <>
              <p className="text-[28px] leading-tight font-bold">
                {page.recipient.name}
              </p>
              {page.recipient.wishlist.length === 0 ? (
                <Hint>
                  Their wishlist is empty so far. Ask Santa to pass them a
                  question!
                </Hint>
              ) : (
                <List>
                  {page.recipient.wishlist.map((item, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: read-only list
                    <ListRow key={i}>
                      <span className="grid size-[22px] shrink-0 place-items-center rounded-full border-[1.5px] border-input text-primary">
                        <Gift className="size-[13px]" strokeWidth={2.4} />
                      </span>
                      <ItemText item={item} />
                    </ListRow>
                  ))}
                </List>
              )}
              <Hint>
                Want to ask them something? Text or call Santa and he'll pass it
                on anonymously.
              </Hint>
            </>
          ) : (
            <Hint>
              Santa hasn't revealed pairings yet. He'll call you when he does.
            </Hint>
          )}
        </Section>

        <Wishlist page={page} run={run} />
        <Preferences page={page} run={run} />
      </Page>
    </>
  );
}

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <>
      <dt className="flex items-center gap-2 text-sm text-subtle">
        <Icon className="size-4" />
        {label}
      </dt>
      <dd className="mb-2.5 min-[460px]:mb-0">{children}</dd>
    </>
  );
}

function ItemText({
  item,
}: {
  item: { description: string; url: string | null };
}) {
  return (
    <span className="min-w-0 flex-1">
      {item.url ? (
        <a href={item.url} target="_blank" rel="noreferrer">
          {item.description}
        </a>
      ) : (
        item.description
      )}
    </span>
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
    <Section title="Your wishlist" count={page.wishlist.length}>
      {page.wishlist.length === 0 ? (
        <Hint>
          Nothing yet. Add a few ideas so your Secret Santa has something to go
          on.
        </Hint>
      ) : (
        <List>
          {page.wishlist.map((item) => (
            <ListRow key={item.id}>
              <ItemText item={item} />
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
          <Button
            type="submit"
            variant="outline"
            disabled={!description.trim() && !url.trim()}
          >
            <Plus />
            Add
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
      <form className="flex flex-col gap-3.5" onSubmit={save}>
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
                className="flex cursor-pointer items-center gap-3 rounded-md border border-input px-3.5 py-3 text-[15px] transition-colors hover:border-subtle has-data-checked:border-primary has-data-checked:bg-primary/7"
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
        <Hint>Santa never calls or texts during your quiet hours.</Hint>
        <div>
          <Button type="submit" variant="outline">
            Save
          </Button>
        </div>
      </form>
    </Section>
  );
}
