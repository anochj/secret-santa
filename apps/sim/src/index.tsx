import type { SimAppType } from "@secret-santa/api/sim";
import { hc, type InferResponseType } from "hono/client";
import { Box, render, Text, useApp, useInput, useWindowSize } from "ink";
import TextInput from "ink-text-input";
import { useEffect, useRef, useState } from "react";
import {
  type Action,
  fitLines,
  fromSanta,
  parseInput,
  stepPhone,
  toLine,
  unread,
} from "./logic";

// The sim TUI (decision 0025): plays the fake participants of a sim-mode API.
// It only talks to the API's localhost sim server, never to SQLite.

const SIM_URL = process.env.SIM_URL ?? "http://127.0.0.1:3001";
const api = hc<SimAppType>(SIM_URL);

type Snapshot = InferResponseType<typeof api.state.$get>;
type Participant = Snapshot["participants"][number];

const PEOPLE_WIDTH = 30;
const HELP =
  "Tab/↑↓ person · Enter: text Santa, or speak on a call · /call /answer /decline /hangup /skip /quit";

async function run(action: Action, phone: string): Promise<string | null> {
  const send = async (
    request: Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>,
  ) => {
    const res = await request;
    if (res.ok) return null;
    const body = (await res.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    return typeof body?.error === "string"
      ? body.error
      : `The sim server answered ${res.status}.`;
  };
  switch (action.type) {
    case "text":
      return send(api.sms.$post({ json: { from: phone, body: action.body } }));
    case "say":
      return send(
        api.calls[":id"].say.$post({
          param: { id: action.conversationId },
          json: { text: action.text },
        }),
      );
    case "call":
      return send(api.calls.$post({ json: { phone } }));
    case "answer":
      return send(
        api.calls[":id"].answer.$post({ param: { id: action.conversationId } }),
      );
    case "decline":
      return send(
        api.calls[":id"].decline.$post({
          param: { id: action.conversationId },
        }),
      );
    case "hangup":
      return send(
        api.calls[":id"].hangup.$post({ param: { id: action.conversationId } }),
      );
    case "skip":
      return send(api.skip.$post({ json: { phone } }));
    case "quit":
    case "error":
      return null;
  }
}

function busyLabel(action: Action): string {
  switch (action.type) {
    case "text":
    case "say":
      return "Santa is thinking…";
    case "hangup":
      return "Hanging up and running post-call processing…";
    case "skip":
      return "Skipping the wait and running a scheduler tick…";
    default:
      return "Working…";
  }
}

function App() {
  const { exit } = useApp();
  const { columns, rows } = useWindowSize();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [offline, setOffline] = useState(false);
  // By phone, not position: the list re-sorts when the dashboard changes it.
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // How many of Santa's entries each phone has had on screen.
  const seen = useRef(new Map<string, number>());

  // Requests are numbered so a slow poll can't overwrite a newer snapshot.
  const requested = useRef(0);
  const applied = useRef(0);
  const refresh = async () => {
    const n = ++requested.current;
    try {
      const next = await (await api.state.$get()).json();
      if (n < applied.current) return;
      applied.current = n;
      setSnapshot(next);
      setOffline(false);
    } catch {
      if (n >= applied.current) setOffline(true);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: start polling once
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, []);

  const people = snapshot?.participants ?? [];
  const person: Participant | undefined =
    people.find((p) => p.phone === selectedPhone) ?? people[0];
  const log = snapshot?.log ?? [];
  const call = snapshot?.calls.find((c) => c.phone === person?.phone);

  if (person)
    seen.current.set(person.phone, fromSanta(log, person.phone).length);

  // If the selected person left the list, the half-typed line was theirs.
  useEffect(() => {
    if (!person || person.phone === selectedPhone) return;
    if (selectedPhone !== null) setInput("");
    setSelectedPhone(person.phone);
  }, [person, selectedPhone]);

  useInput((_, key) => {
    const step =
      key.tab || key.downArrow ? (key.shift ? -1 : 1) : key.upArrow ? -1 : 0;
    const next = stepPhone(
      people.map((p) => p.phone),
      person?.phone,
      step,
    );
    if (!next || next === person?.phone) return;
    setSelectedPhone(next);
    // A half-typed line was meant for the person you were on.
    setInput("");
    setNotice(null);
  });

  const submit = async (value: string) => {
    if (busy || !person) return;
    const action = parseInput(value, call);
    if (!action) return;
    setInput("");
    if (action.type === "quit") return exit();
    if (action.type === "error") return setNotice(action.message);
    setNotice(null);
    setBusy(busyLabel(action));
    try {
      setNotice(await run(action, person.phone));
    } catch (error) {
      setNotice(`Couldn't reach the sim server: ${String(error)}`);
    } finally {
      // The action may have started or ended a call: don't let the next line
      // be read against the old state (a greeting sent as a text).
      await refresh();
      setBusy(null);
    }
  };

  const threadWidth = columns - PEOPLE_WIDTH - 4;
  const threadRows = rows - 9;
  const lines = person
    ? fitLines(
        log
          .filter((e) => e.phone === person.phone)
          .map((e) => toLine(e, person.name)),
        threadRows,
        threadWidth,
      )
    : [];

  return (
    <Box flexDirection="column" height={rows}>
      <Box flexGrow={1}>
        <Box
          width={PEOPLE_WIDTH}
          flexShrink={0}
          flexDirection="column"
          borderStyle="round"
          paddingX={1}
        >
          <Text bold>Fake participants</Text>
          {people.length === 0 && (
            <Text dimColor wrap="wrap">
              {offline
                ? `Can't reach ${SIM_URL}. Is the API running with SIM_MODE=1?`
                : "None yet. In the dashboard, add people with 555-0100 to 555-0199 numbers."}
            </Text>
          )}
          {people.map((p) => (
            <PersonRow
              key={p.phone}
              person={p}
              active={p.phone === person?.phone}
              unread={unread(log, p.phone, seen.current.get(p.phone) ?? 0)}
              ringing={snapshot?.calls.some(
                (c) => c.phone === p.phone && c.state === "ringing",
              )}
              live={snapshot?.calls.some(
                (c) => c.phone === p.phone && c.state === "live",
              )}
            />
          ))}
        </Box>
        <Box
          flexGrow={1}
          flexDirection="column"
          borderStyle="round"
          paddingX={1}
        >
          <Text bold>
            {person
              ? `${person.name} · ${person.phone} · ${person.eventName} (${person.eventStatus})`
              : "No one selected"}
            {call?.state === "live" ? "  📞 on a call" : ""}
          </Text>
          {lines.map((line) => (
            <Text key={line.id} wrap="wrap">
              <Text dimColor>{line.time} </Text>
              <Text
                bold
                color={
                  line.tone === "santa"
                    ? "red"
                    : line.tone === "me"
                      ? "green"
                      : "yellow"
                }
              >
                {line.who}:
              </Text>{" "}
              {line.text}
            </Text>
          ))}
        </Box>
      </Box>
      <Box borderStyle="round" paddingX={1}>
        <Text color="cyan">
          {busy ? "… " : call?.state === "live" ? "🗣  " : "> "}
        </Text>
        {busy ? (
          <Text dimColor>{busy}</Text>
        ) : (
          <TextInput
            value={input}
            onChange={setInput}
            onSubmit={submit}
            placeholder={
              person
                ? call?.state === "live"
                  ? `Speak as ${person.name}…`
                  : `Text Santa as ${person.name}…`
                : ""
            }
          />
        )}
      </Box>
      <Text color="yellow">{notice ?? " "}</Text>
      <Text dimColor>{HELP}</Text>
    </Box>
  );
}

/** `Nov 13 11:00`, in this machine's time zone. */
function shortTime(iso: string): string {
  const d = new Date(iso);
  const month = d.toLocaleString("en-CA", { month: "short" });
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${month} ${d.getDate()} ${hh}:${mm}`;
}

function PersonRow(props: {
  person: Participant;
  active: boolean;
  unread: number;
  ringing?: boolean;
  live?: boolean;
}) {
  const { person, active } = props;
  const next = person.pending[0];
  const due = next ? `${next.kind} ${shortTime(next.dueAt)}` : null;
  return (
    <Box flexDirection="column">
      <Text color={active ? "cyan" : undefined} bold={active}>
        {active ? "› " : "  "}
        {person.name}
        {props.ringing ? " 📞 ringing" : props.live ? " 📞" : ""}
        {props.unread > 0 ? ` ✉ ${props.unread}` : ""}
      </Text>
      {due && <Text dimColor>{`    ${due}`}</Text>}
    </Box>
  );
}

// Ink reads keys in raw mode, which needs a real terminal. `bun run --filter`
// doesn't pass one through, so the root `sim` script runs this file directly.
if (!process.stdin.isTTY) {
  console.error("The sim needs an interactive terminal: run `bun run sim`.");
  process.exit(1);
}
render(<App />, { alternateScreen: true });
