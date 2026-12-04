import { CircleAlert, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Character } from "@/components/character";
import { Hint, Page } from "@/components/layout";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type EventList, type Me, send } from "../api";
import { characterFor } from "../characters";
import { formatPhone } from "../format";
import { useTitle } from "../use-title";

export function EventsPage({ me }: { me: Me }) {
  useTitle("Workshops");
  const [list, setList] = useState<EventList | null>(null);

  const load = useCallback(async () => {
    const res = await api.events.$get();
    if (res.ok) setList(await res.json());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!list)
    return (
      <Page>
        <p className="text-muted-foreground">Loading…</p>
      </Page>
    );
  return (
    <Page>
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl leading-tight font-bold">Workshops</h1>
        <Hint>Each workshop is one Secret Santa exchange.</Hint>
      </div>
      {me.superadmin &&
        list.failedWebhooks !== null &&
        list.failedWebhooks > 0 && (
          <p className="flex items-start gap-2.5 rounded-2xl bg-warning-tint px-4 py-3 text-sm text-warning">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {list.failedWebhooks} webhook{list.failedWebhooks === 1 ? "" : "s"}{" "}
            failed and wait for a replay.
          </p>
        )}

      {list.events.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-input px-6 py-12 text-center">
          <div className="flex items-end" aria-hidden="true">
            <Character name="snowman" size={56} className="-mr-2" />
            <Character name="penguin" size={56} />
          </div>
          <p className="text-base font-semibold">No workshops yet.</p>
          <Hint>Santa's waiting by the phone.</Hint>
          {me.superadmin && (
            <div className="mt-2 w-full max-w-md text-left">
              <NewWorkshop onCreated={load} />
            </div>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {list.events.map((event) => (
            <li key={event.id}>
              <a
                href={`#/events/${event.id}`}
                className="flex h-full flex-col gap-4 rounded-2xl border p-[18px] no-underline transition-colors hover:border-foreground"
              >
                <div className="flex items-start gap-3">
                  <Character name={characterFor(event.id)} size={48} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="text-base font-bold">{event.name}</span>
                    <StatusBadge status={event.status} />
                  </div>
                </div>
                <div className="mt-auto flex flex-col gap-1 text-[13px] text-muted-foreground">
                  <span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {event.participantCount}
                    </span>{" "}
                    on the Nice List
                  </span>
                  <span>
                    {event.organizers.length === 0
                      ? "No head elves yet"
                      : `Head elves: ${event.organizers
                          .map((o) => `${o.name} ${formatPhone(o.phone)}`)
                          .join(", ")}`}
                  </span>
                </div>
              </a>
            </li>
          ))}
          {me.superadmin && (
            <li>
              <NewWorkshop onCreated={load} />
            </li>
          )}
        </ul>
      )}
    </Page>
  );
}

/**
 * A dashed "New workshop" card that opens into a name field, so creating
 * a workshop stays out of the way until someone wants to.
 */
function NewWorkshop({ onCreated }: { onCreated: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const outcome = await send(api.events.$post({ json: { name } }));
    setBusy(false);
    if (!outcome.ok) return toast.error(outcome.message);
    toast.success(`Created ${name}.`);
    setName("");
    setOpen(false);
    await onCreated();
  };

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-full min-h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-input p-[18px] font-semibold text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
      >
        <Plus className="size-5" />
        New workshop
      </button>
    );
  return (
    <form
      onSubmit={create}
      className="flex h-full flex-col gap-3 rounded-2xl border-[1.5px] border-foreground p-[18px]"
    >
      <Label>
        Workshop name
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Family Christmas 2026"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          autoFocus
          required
        />
      </Label>
      <div className="mt-auto flex gap-2">
        <Button type="submit" disabled={busy || !name.trim()}>
          Create
        </Button>
        <Button type="button" variant="text" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
