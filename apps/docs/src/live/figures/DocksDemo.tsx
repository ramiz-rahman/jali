/**
 * The `/learn/docks` demo: the shop's support desk. Tickets and the ticket beside it are tiled panes in the layout;
 * Assistant, Inspector and Console are docks. The ticket chosen in Tickets is the one the ticket pane, Assistant and
 * Inspector show, and Console logs what the docks do: `jali.on("dock")` for opening, closing and moving, and each
 * dock's place and size as Jali fits them to the room. Above it: a toggle for each dock (with where it is now), the
 * frame's width, and the layout's presets and Reset.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import {
  ArrowCounterClockwiseIcon,
  ChatCircleIcon,
  EnvelopeSimpleIcon,
  PhoneIcon,
  SlidersHorizontalIcon,
  SparkleIcon,
  TerminalWindowIcon,
  TicketIcon,
  TrayIcon,
  type Icon,
} from "@phosphor-icons/react";
import { createJali, row, type DockPlace, type DockState, type Jali } from "jali-layout";
import { chooser } from "jali-layout/chooser";
import { dock, docks } from "jali-layout/docks";
import { palette } from "jali-layout/palette";
import { popOut } from "jali-layout/pop-out";
import { definePane, useHydrated, usePaneState, useTitle } from "jali-layout/react";
import { customerById, type Customer } from "../shop/data";
import { Avatar } from "../shop/ui/Avatar";
import { embedded, useEmbeddedId } from "../workspace/embedded";
import { LiveWorkspace } from "../workspace/LiveWorkspace";

/* ---------- the desk: the shop's customers, writing in about their orders ---------- */

type Status = "Open" | "Pending" | "Solved";
type Priority = "Urgent" | "High" | "Normal" | "Low";
type Channel = "Email" | "Chat" | "Phone";

interface Ticket {
  id: number;
  /** The shop's customer (shop/data.ts), and the order they write about. */
  customer: number;
  order: number;
  subject: string;
  status: Status;
  priority: Priority;
  sla: string;
  /** How the SLA stands: `soon` is close to breaching, `met` is done. */
  due: "soon" | "ok" | "met";
  channel: Channel;
  received: string;
  message: string;
  /** Assistant's suggestions for this ticket: a question back, and the fix. */
  ask: string;
  fix: string;
}

const TICKETS: readonly Ticket[] = [
  {
    id: 101,
    customer: 12,
    order: 1047,
    subject: "Gift wrap for the tiffin carrier",
    status: "Open",
    priority: "Normal",
    sla: "3 h left",
    due: "ok",
    channel: "Email",
    received: "12 min ago",
    message:
      "Hi! Order 1047 is a birthday present for my mum. Could you gift wrap the brass tiffin carrier before it ships? Happy to pay for it.",
    ask: "Would you like a card with it? Send me the message and I'll write it in before we wrap it.",
    fix: "We've gift wrapped the tiffin carrier at no charge. Order 1047 ships today, so it should reach you tomorrow.",
  },
  {
    id: 102,
    customer: 7,
    order: 1048,
    subject: "Aprons needed before Friday",
    status: "Pending",
    priority: "High",
    sla: "45 min left",
    due: "soon",
    channel: "Phone",
    received: "1 h ago",
    message:
      "Our café opens on Friday and we still need the 12 batik aprons from order 1048. Can they reach Joo Chiat by Thursday?",
    ask: "Which address should the courier use, the café or your kitchen? Is anyone there after 4 pm?",
    fix: "I've booked a courier for Thursday morning, so the aprons will be with you well before Friday. Tracking follows by email.",
  },
  {
    id: 103,
    customer: 31,
    order: 1043,
    subject: "Teak board arrived cracked",
    status: "Open",
    priority: "Urgent",
    sla: "20 min left",
    due: "soon",
    channel: "Chat",
    received: "3 h ago",
    message:
      "The teak serving board from order 1043 has a crack along the grain. I've attached two photos. Can I swap it for a new one?",
    ask: "Sorry about that. Does the crack go all the way through? It helps our supplier.",
    fix: "A replacement board goes out today. There's no need to send the cracked one back.",
  },
  {
    id: 104,
    customer: 23,
    order: 1045,
    subject: "Wholesale terms for next year",
    status: "Open",
    priority: "Low",
    sla: "2 days left",
    due: "ok",
    channel: "Email",
    received: "Yesterday",
    message:
      "Our annual terms end in December. If we commit to 20 woks a quarter, can we keep this year's prices?",
    ask: "Happy to look at it. Roughly how many steamers and claypots would you add to the woks?",
    fix: "Good news: we can hold this year's wok prices for next year at 20 a quarter. I'll send the new terms to sign.",
  },
  {
    id: 105,
    customer: 37,
    order: 1041,
    subject: "Collect from the shop instead",
    status: "Solved",
    priority: "Low",
    sla: "Met",
    due: "met",
    channel: "Chat",
    received: "Sat",
    message:
      "Could I pick up the claypots from the Katong shop on Saturday instead of having them delivered?",
    ask: "Of course. What time on Saturday suits you? We're open from 10 to 6.",
    fix: "All set: your claypots are at the Katong counter under your name. See you on Saturday.",
  },
];

const ticketById = (id: number) => TICKETS.find((t) => t.id === id) ?? TICKETS[0]!;
const customerOf = (t: Ticket) => customerById(t.customer)!;

const CHANNEL_ICON: Record<Channel, Icon> = {
  Email: EnvelopeSimpleIcon,
  Chat: ChatCircleIcon,
  Phone: PhoneIcon,
};

/** The ticket chosen in Tickets: what the ticket pane, Assistant and Inspector show. */
const DeskContext = createContext<{ ticket: Ticket; select(id: number): void } | null>(null);
const useDesk = () => useContext(DeskContext)!;

function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="live-desk-status" data-status={status.toLowerCase()}>
      {status}
    </span>
  );
}

/** Priority as three bars, filled to its level (Urgent in the failed colour). */
const LEVEL: Record<Priority, number> = { Low: 1, Normal: 2, High: 3, Urgent: 3 };
function PriorityMark({ priority }: { priority: Priority }) {
  return (
    <svg
      className="live-desk-priority"
      data-priority={priority.toLowerCase()}
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden
    >
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1.5 + i * 4}
          y={9 - i * 3}
          width="3"
          height={4 + i * 3}
          rx="1"
          fill="currentColor"
          opacity={i < LEVEL[priority] ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/* ---------- the tiled panes ---------- */

/** The list's keys: from the chosen ticket's index to the next one's. */
const LIST_KEYS: Record<string, (i: number) => number> = {
  ArrowDown: (i) => Math.min(i + 1, TICKETS.length - 1),
  ArrowUp: (i) => Math.max(i - 1, 0),
  Home: () => 0,
  End: () => TICKETS.length - 1,
};

function TicketsPane() {
  const { ticket, select } = useDesk();
  const rowId = `${useId()}-t`;
  const open = TICKETS.filter((t) => t.status !== "Solved").length;
  const onKey = (e: KeyboardEvent) => {
    const to = LIST_KEYS[e.key];
    if (!to) return;
    e.preventDefault();
    select(TICKETS[to(TICKETS.indexOf(ticket))]!.id);
  };
  return (
    <div className="live-k live-desk-inbox">
      <div className="live-k-toolbar">
        <span>Inbox</span>
        <span>{open} open</span>
      </div>
      <ul
        role="listbox"
        aria-label="Tickets"
        tabIndex={0}
        onKeyDown={onKey}
        aria-activedescendant={rowId + ticket.id}
      >
        {TICKETS.map((t) => {
          const c = customerOf(t);
          return (
            <li
              key={t.id}
              id={rowId + t.id}
              role="option"
              aria-selected={t.id === ticket.id}
              data-status={t.status.toLowerCase()}
              onClick={() => select(t.id)}
            >
              <Avatar customer={c} size={28} />
              <span className="live-desk-row">
                <span className="live-desk-row-top">
                  <b>{c.name}</b>
                  <time>{t.received}</time>
                </span>
                <span className="live-desk-row-subject">{t.subject}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TicketPane() {
  const { ticket: t } = useDesk();
  const c = customerOf(t);
  const ChannelIcon = CHANNEL_ICON[t.channel];
  useTitle(`Ticket #${t.id}`);
  return (
    <article className="live-k live-desk-ticket">
      <header className="live-desk-ticket-head">
        <h3>{t.subject}</h3>
        <StatusBadge status={t.status} />
      </header>
      <div className="live-desk-from">
        <Avatar customer={c} size={32} />
        <span className="live-desk-from-text">
          <b>{c.name}</b>
          <span className="live-k-sub">
            {c.plan} · order {t.order}
          </span>
        </span>
        <span className="live-desk-from-when">
          <ChannelIcon size={14} aria-hidden />
          {t.received}
        </span>
      </div>
      <p className="live-desk-message">{t.message}</p>
    </article>
  );
}

/* ---------- the docks ---------- */

const greet = (c: Customer, body: string) => `Hi ${c.short},\n\n${body}`;

function AssistantPane() {
  const { ticket: t } = useDesk();
  const c = customerOf(t);
  // One draft per ticket, kept with the dock's pane state: it stays as the dock moves, floats or pops out.
  const [drafts, setDrafts] = usePaneState<Record<string, string>>("drafts", {});
  const draft = drafts[t.id] ?? "";
  const field = useRef<HTMLTextAreaElement>(null);
  const suggested = useRef(false);
  const write = (text: string) => setDrafts((d) => ({ ...d, [t.id]: text }));
  // A suggestion starts the reply, or adds a paragraph to what is there, and the caret follows it.
  const suggest = (body: string) => {
    suggested.current = true;
    write(draft.trim() ? `${draft.trimEnd()}\n\n${body}` : greet(c, body));
  };
  useLayoutEffect(() => {
    const el = field.current;
    if (!suggested.current || !el) return;
    suggested.current = false;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    el.scrollTop = el.scrollHeight;
  }, [draft]);
  const suggestions = [
    {
      label: "Acknowledge",
      body: `Thanks for getting in touch about order ${t.order}. I'm on it and will reply within the hour.`,
    },
    { label: "Ask for details", body: t.ask },
    { label: "Offer a fix", body: t.fix },
  ];
  return (
    <div className="live-desk-assistant">
      <p className="live-desk-context">
        Replying to <b>{c.name}</b> · #{t.id}
      </p>
      <div className="live-desk-chips" role="group" aria-label="Suggested replies">
        {suggestions.map((s) => (
          <button
            key={s.label}
            type="button"
            className="live-desk-chip"
            onClick={() => suggest(s.body)}
          >
            <SparkleIcon size={12} aria-hidden />
            {s.label}
          </button>
        ))}
      </div>
      <textarea
        ref={field}
        className="live-desk-draft"
        aria-label={`Reply to ${c.name}`}
        placeholder="Write a reply, or start from a suggestion."
        value={draft}
        onChange={(e) => write(e.target.value)}
      />
      <div className="live-desk-foot">
        <span>
          Kept with <code>usePaneState</code>
        </span>
        {draft ? (
          <button type="button" className="live-desk-clear" onClick={() => write("")}>
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}

function InspectorPane() {
  const { ticket: t } = useDesk();
  const c = customerOf(t);
  const ChannelIcon = CHANNEL_ICON[t.channel];
  return (
    <div className="live-desk-inspector">
      <p className="live-desk-context">
        #{t.id} · {c.name}
      </p>
      <dl className="live-desk-props">
        <div>
          <dt>Status</dt>
          <dd>
            <StatusBadge status={t.status} />
          </dd>
        </div>
        <div>
          <dt>Priority</dt>
          <dd>
            <PriorityMark priority={t.priority} />
            {t.priority}
          </dd>
        </div>
        <div>
          <dt>SLA</dt>
          <dd data-due={t.due}>{t.sla}</dd>
        </div>
        <div>
          <dt>Channel</dt>
          <dd>
            <ChannelIcon size={14} aria-hidden />
            {t.channel}
          </dd>
        </div>
        <div>
          <dt>Order</dt>
          <dd className="live-desk-mono">{t.order}</dd>
        </div>
      </dl>
    </div>
  );
}

/** One line in Console: when, what kind of change, and to which dock. */
interface LogLine {
  key: number;
  time: string;
  verb: "open" | "close" | "move" | "float" | "out" | "sheet" | "size" | "layout";
  text: string;
  /** Lines with the same `merge` in a row are one line, brought up to date (a divider dragged). */
  merge?: string;
}

const LogContext = createContext<readonly LogLine[]>([]);

function ConsolePane() {
  const log = useContext(LogContext);
  const list = useRef<HTMLOListElement>(null);
  const last = log.at(-1);
  // The newest line in view, as a terminal does.
  useLayoutEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);
  return (
    <ol ref={list} className="live-desk-log" aria-label="Dock events" tabIndex={0}>
      {log.map((l) => (
        <li key={l.key} data-verb={l.verb}>
          <time>{l.time}</time>
          <span className="live-desk-verb">{l.verb}</span>
          <span className="live-desk-text">{l.text}</span>
        </li>
      ))}
    </ol>
  );
}

const DOCKS: Record<string, { title: string; icon: Icon }> = {
  assistant: { title: "Assistant", icon: SparkleIcon },
  inspector: { title: "Inspector", icon: SlidersHorizontalIcon },
  console: { title: "Console", icon: TerminalWindowIcon },
};
const dockMeta = (id: string) => DOCKS[id] ?? { title: id, icon: SparkleIcon };
const dockName = (id: string) => dockMeta(id).title;

const ticketsPane = definePane("tickets", {
  params: {},
  title: () => "Tickets",
  icon: TrayIcon,
  width: { min: 240, comfortable: 300 },
  height: { min: 160, comfortable: 240 },
  Component: TicketsPane,
});

const ticketPane = definePane("ticket", {
  params: { id: Number },
  title: ({ id }) => `Ticket #${id}`,
  icon: TicketIcon,
  width: { min: 260, comfortable: 340 },
  height: { min: 160, comfortable: 240 },
  Component: TicketPane,
});

const assistantPane = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  icon: SparkleIcon,
  width: { min: 220, comfortable: 260 },
  height: { min: 150, comfortable: 200 },
  Component: AssistantPane,
});

const inspectorPane = definePane("inspector", {
  params: {},
  title: () => "Inspector",
  icon: SlidersHorizontalIcon,
  width: { min: 200, comfortable: 240 },
  height: { min: 130, comfortable: 180 },
  Component: InspectorPane,
});

const consolePane = definePane("console", {
  params: {},
  title: () => "Console",
  icon: TerminalWindowIcon,
  width: { min: 220, comfortable: 280 },
  height: { min: 100, comfortable: 130 },
  Component: ConsolePane,
});

const PRESETS = [
  { id: "triage", label: "Triage", layout: row(ticketsPane({}), ticketPane({ id: 101 })) },
  { id: "single", label: "Single", layout: ticketPane({ id: 101 }) },
];

/** The frame's widths, each where the docks change how they fit (the hint says how). */
const WIDTHS = [
  { label: "Full", px: 0, hint: "The column's whole width" },
  { label: "760px", px: 760, hint: "Docks shrink before the panes give way" },
  { label: "640px", px: 640, hint: "No room beside the panes: a side dock floats" },
  { label: "420px", px: 420, hint: "One pane at a time: a dock shows as a sheet" },
] as const;

/* ---------- the instance, and what the bar and Console read from it ---------- */

function makeJali(id: string): Jali {
  return createJali({
    ...embedded(id),
    panes: [ticketsPane, ticketPane, assistantPane, inspectorPane, consolePane],
    presets: PRESETS,
    features: [
      docks([
        dock("assistant", assistantPane({}), {
          at: "right",
          open: true,
          places: ["left", "right", "bottom", "float", "out"],
          size: {
            width: { min: 220, default: 260, max: 0.45 },
            height: { min: 180, default: 240, max: 0.5 },
          },
        }),
        dock("inspector", inspectorPane({}), {
          at: "right",
          places: ["left", "right", "bottom", "float"],
          size: { width: { min: 200, default: 240 }, height: { min: 160, default: 200 } },
        }),
        dock("console", consolePane({}), {
          at: "bottom",
          open: true,
          places: ["bottom", "top", "float"],
          size: { width: { min: 320, default: 420 }, height: { min: 100, default: 120, max: 220 } },
        }),
      ]),
      palette(),
      chooser(),
      popOut(),
    ],
    name: "Docks demo",
    label: "Support desk with docks",
  });
}

const useSubscribe = (jali: Jali) => useCallback((cb: () => void) => jali.subscribe(cb), [jali]);

/** The docks, as a list that is a new array only when one opens, closes or changes place. */
function useDockList(jali: Jali): readonly DockState[] {
  const cache = useRef<{ key: string; list: readonly DockState[] } | null>(null);
  const read = () => {
    const list = jali.docks.list();
    const key = list.map((d) => `${d.id}:${d.open}:${d.place}`).join();
    const hit = cache.current;
    if (hit?.key === key) return hit.list;
    cache.current = { key, list };
    return list;
  };
  return useSyncExternalStore(useSubscribe(jali), read, read);
}

function usePresetId(jali: Jali): string | undefined {
  const read = () => jali.get().presetId;
  return useSyncExternalStore(useSubscribe(jali), read, read);
}

const clock = () =>
  new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** A line before its time and key: its verb, its words, and what it merges with. */
type LineOf = [verb: LogLine["verb"], text: string, merge?: string];

/** A new line, or the last one brought up to date when they merge; the newest 40. */
function append(log: readonly LogLine[], line: LogLine): readonly LogLine[] {
  const merges = !!line.merge && log.at(-1)?.merge === line.merge;
  return [...(merges ? log.slice(0, -1) : log), line].slice(-40);
}

/** Where a dock went, in words, when the person moved it somewhere apart from the edges. */
const APART: Partial<Record<DockPlace, LineOf>> = {
  float: ["float", "over the panes"],
  out: ["out", "its own window"],
};

/** What the person did (`jali.on("dock")`): opened, closed or moved a dock. `was`: whether it was open before. */
function dockLine(e: { id: string; open: boolean; at: DockPlace }, was: boolean): LineOf {
  const name = dockName(e.id);
  if (!e.open) return ["close", name];
  const [verb, where]: LineOf = was ? (APART[e.at] ?? ["move", e.at]) : ["open", e.at];
  return [verb, `${name} · ${where}`];
}

/** A dock Jali fits to the room: open, and not in a window of its own. */
const fitted = (d: DockState | undefined): d is DockState => d?.open === true && d.place !== "out";

/** Both before and after are fitted, at the place the person chose: what changed is Jali's doing. */
const sameChoice = (p: DockState | undefined, d: DockState): p is DockState =>
  fitted(p) && fitted(d) && p.at === d.at;

/** Jali showed the dock somewhere else: a sheet on a phone, floating for want of room, or back at its edge. */
function placeLine(d: DockState): LineOf {
  const name = dockName(d.id);
  if (d.place === "sheet") return ["sheet", `${name} · one pane at a time`];
  return d.place === "float"
    ? ["float", `${name} · no room at ${d.at}`]
    : ["move", `${name} · back at ${d.place}`];
}

/** Jali, or a divider, sized the dock: one line while it is being dragged, with its size on the axis it is at. */
const sizeLine = (p: DockState, d: DockState): LineOf | undefined => {
  const axis = d.place === "top" || d.place === "bottom" ? "height" : "width";
  return p.size[axis] === d.size[axis] || d.place === "sheet"
    ? undefined
    : ["size", `${dockName(d.id)} · ${Math.round(d.size[axis])}px`, `size:${d.id}`];
};

/** What Jali did to fit a dock the person left where it was. */
function fitLine(p: DockState | undefined, d: DockState): LineOf | undefined {
  if (!sameChoice(p, d)) return undefined;
  return p.place === d.place ? sizeLine(p, d) : placeLine(d);
}

/** A layout change: Reset, a preset, or the panes moved. */
function layoutLine(action: string | undefined, presetId: string | undefined): string {
  if (action === "resetLayout") return "Reset layout";
  const preset = action === "preset" ? PRESETS.find((p) => p.id === presetId) : undefined;
  return preset ? `${preset.label} preset` : "Panes rearranged";
}

const byId = (list: readonly DockState[]) => new Map(list.map((d) => [d.id, d]));

/**
 * Console's lines. `jali.on("dock")` says when a dock opens, closes or is moved; between those, a dock's place and
 * size change only as Jali fits it to the room (it floats when there is none beside the panes, and comes back), which
 * the docks' list shows. Layout changes come in as `layout` lines: the docks stay where they are.
 */
function useDockLog(jali: Jali): readonly LogLine[] {
  const [log, setLog] = useState<readonly LogLine[]>(() =>
    jali.docks
      .list()
      .filter((d) => d.open)
      .map((d, i): LogLine => ({
        key: i,
        time: clock(),
        verb: "open",
        text: `${dockName(d.id)} · ${d.place ?? d.at}`,
      })),
  );
  useEffect(() => {
    let key = 1000;
    const push = ([verb, text, merge]: LineOf) =>
      setLog((prev) =>
        append(prev, { key: key++, time: clock(), verb, text, ...(merge ? { merge } : {}) }),
      );

    // What the person did: open, close, or a new place.
    const chosen = new Map(jali.docks.list().map((d) => [d.id, d.open]));
    const offDock = jali.on("dock", (e) => {
      push(dockLine(e, !!chosen.get(e.id)));
      chosen.set(e.id, e.open);
    });

    // What Jali did to fit them: the place shown and the size, while the person's choice stays the same.
    let shown = byId(jali.docks.list());
    const offFit = jali.subscribe(() => {
      const next = byId(jali.docks.list());
      for (const [id, d] of next) {
        const line = fitLine(shown.get(id), d);
        if (line) push(line);
      }
      shown = next;
    });

    const offLayout = jali.on("layout", (e) => {
      const what = layoutLine(e.action, jali.get().presetId);
      push(["layout", what, `layout:${what}`]);
    });
    return () => {
      offDock();
      offFit();
      offLayout();
    };
  }, [jali]);
  return log;
}

/* ---------- the figure ---------- */

/** A dock's toggle in the bar: its icon and name, and where it is now while it is open. The bar is on the page before
 *  the workspace is, so until then it says the edge the dock was given: a server doesn't know the room there is. */
function DockToggle({ dock: d, onToggle }: { dock: DockState; onToggle(): void }) {
  const { title, icon: DockIcon } = dockMeta(d.id);
  const place = (useHydrated() && d.place) || d.at;
  return (
    <button type="button" className="live-docks-toggle" aria-pressed={d.open} onClick={onToggle}>
      <DockIcon size={14} aria-hidden />
      {title}
      {d.open ? <span className="live-docks-place">{place}</span> : null}
    </button>
  );
}

interface DocksDemoProps {
  height?: number;
  caption?: string;
}

export function DocksDemoPart({ height = 440, caption }: DocksDemoProps) {
  const id = useEmbeddedId("docks-demo");
  const [jali] = useState(() => makeJali(id));
  const list = useDockList(jali);
  const presetId = usePresetId(jali);
  const log = useDockLog(jali);
  const [widthPx, setWidthPx] = useState(0);
  const [ticketId, setTicketId] = useState(101);
  const desk = useMemo(() => ({ ticket: ticketById(ticketId), select: setTicketId }), [ticketId]);

  return (
    <figure className="live-figure" data-live="docks">
      <div className="live-docks-bar">
        <div className="live-docks-group" role="group" aria-labelledby={`${id}-docks`}>
          <span id={`${id}-docks`} className="live-docks-label">
            Docks
          </span>
          {list.map((d) => (
            <DockToggle key={d.id} dock={d} onToggle={() => jali.docks.toggle(d.id)} />
          ))}
        </div>
        <div
          className="live-docks-group live-docks-widths"
          role="group"
          aria-labelledby={`${id}-width`}
        >
          <span id={`${id}-width`} className="live-docks-label">
            Width
          </span>
          <div className="live-docks-seg">
            {WIDTHS.map((w) => (
              <button
                key={w.label}
                type="button"
                aria-pressed={widthPx === w.px}
                title={w.hint}
                onClick={() => setWidthPx(w.px)}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>
        <div
          className="live-docks-group live-docks-layout"
          role="group"
          aria-labelledby={`${id}-layout`}
        >
          <span id={`${id}-layout`} className="live-docks-label">
            Layout
          </span>
          <div className="live-docks-seg">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={presetId === p.id}
                onClick={() => jali.actions.preset(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="live-docks-reset"
            onClick={() => jali.actions.resetLayout()}
          >
            <ArrowCounterClockwiseIcon size={13} aria-hidden />
            Reset
          </button>
        </div>
      </div>
      <div className="live-frame-room">
        <div
          className="live-frame-box live-docks-stage"
          style={widthPx ? { maxWidth: widthPx } : undefined}
        >
          <DeskContext.Provider value={desk}>
            <LogContext.Provider value={log}>
              <LiveWorkspace jali={jali} height={height} />
            </LogContext.Provider>
          </DeskContext.Provider>
        </div>
      </div>
      {caption ? <figcaption className="live-caption">{caption}</figcaption> : null}
    </figure>
  );
}
