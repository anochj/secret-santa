import { CircleAlert, Plus } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Page } from "@/components/layout";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, type EventList, type Me, send } from "../api";
import { formatPhone } from "../format";

export function EventsPage({ me }: { me: Me }) {
  const [list, setList] = useState<EventList | null>(null);
  const [name, setName] = useState("");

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
    if (!outcome.ok) return toast.error(outcome.message);
    toast.success(`Created ${name}.`);
    setName("");
    await load();
  };

  if (!list)
    return (
      <Page>
        <p className="text-muted-foreground">Loading…</p>
      </Page>
    );
  return (
    <Page>
      <h1 className="text-[25px] leading-tight font-bold sm:text-3xl">
        Events
      </h1>
      {me.superadmin &&
        list.failedWebhooks !== null &&
        list.failedWebhooks > 0 && (
          <p className="flex items-start gap-2.5 rounded-md bg-warning/12 px-3.5 py-3 text-sm">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            {list.failedWebhooks} webhook{list.failedWebhooks === 1 ? "" : "s"}{" "}
            failed and wait for a replay.
          </p>
        )}
      {list.events.length === 0 ? (
        <p className="text-muted-foreground">No events yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Event</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>People</TableHead>
              <TableHead>Organizers</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.events.map((event) => (
              <TableRow key={event.id}>
                <TableCell className="font-bold">
                  <a href={`#/events/${event.id}`}>{event.name}</a>
                </TableCell>
                <TableCell>
                  <StatusBadge status={event.status} />
                </TableCell>
                <TableCell className="tabular-nums">
                  {event.participantCount}
                </TableCell>
                <TableCell className="min-w-56">
                  {event.organizers
                    .map((o) => `${o.name} ${formatPhone(o.phone)}`)
                    .join(", ") || <span className="text-subtle">—</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {me.superadmin && (
        <form onSubmit={create} className="flex flex-wrap gap-2.5">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New event name, e.g. Family Christmas 2026"
            aria-label="New event name"
            required
            className="min-w-0 flex-1 basis-60"
          />
          <Button type="submit" variant="outline">
            <Plus />
            Create event
          </Button>
        </form>
      )}
    </Page>
  );
}
