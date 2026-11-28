/**
 * The ladder, shared by the ladder pane and the comparison: a capture's conversation as a trace. On the left, the
 * log: one row per packet at the moment it passed the capture point, grouped into chapters that say what each
 * stretch is for (the handshake, the request, a loss and its recovery). On the right, the wire: each packet an arrow
 * between the two ends, leaving or landing on its row, taking half a round trip to cross, so a round trip reads as
 * the V it draws (wire.tsx). The space between rows is the time between packets (layout.ts).
 *
 * Above them, the figures that matter (the round trip, when the request could leave, when the first byte came
 * back), and a bar that stays in view as the log scrolls: Replay, the buffer strip to scrub with
 * (ladder-buffer.tsx), and the clock. Replay runs the trace down the log at a steady pace: arrows draw as far as its
 * line has reached, the packets in flight marked on them, and the selection moves to each packet as it passes.
 *
 * A long conversation (a real capture's can run to thousands of packets) is shown a window at a time, around the
 * packet in view; Earlier and Later move it, and replay carries on into the next. Rows are memoised, and a replay's
 * frame redraws only its line and the packets in flight, so a window of a few hundred stays smooth.
 *
 * The log is one tab stop, a listbox: ↑ ↓ (or J K) move between packets, Page Up and Page Down between chapters, Home
 * and End to either end, Space replays. Picking a packet selects it for the panes that follow this one.
 */
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight, Lock, Pause, Play } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Readout } from "#src/vendor/cyberspec/components/ui/readout.tsx";
import { topLayer } from "#src/packets/fields.ts";
import type { Arrow, LadderModel } from "#src/packets/ladder.ts";
import type { Capture, Layer } from "#src/packets/types.ts";
import { pad2 } from "#src/format.ts";
import { useFxMoves } from "#src/ui/lib/motion.ts";
import { runKey } from "#src/ui/lib/keys.ts";
import { usePaneBody } from "#src/ui/molecules/pane-body.tsx";
import { chapterAt, ms, msText, planRows, span, type RowPlan } from "./layout";
import { useKeepInView } from "./use-keep-in-view";
import { useRowGeometry } from "./use-geometry";
import { useLadderWindow, WINDOW, type View } from "./use-window";
import { LadderBuffer, chapterNumber } from "./buffer";
import { useReplay } from "./use-replay";
import { LadderFlight, LadderWire } from "./wire";

/** The capture time at the replay's line (`y`), read between the rows it sits between. */
function timeAt(ys: readonly number[], arrows: readonly Arrow[], y: number): number | undefined {
  const i = ys.findIndex((r) => r > y);
  if (i <= 0) return i === 0 ? arrows[0]?.t : arrows.at(-1)?.t;
  const ya = ys[i - 1] ?? 0;
  const yb = ys[i] ?? ya;
  const ta = arrows[i - 1]?.t ?? 0;
  const tb = arrows[i]?.t ?? ta;
  return ta + ((tb - ta) * (y - ya)) / Math.max(1, yb - ya);
}

/** The clock on the bar: the replay's time while it runs, else the packet in view's place, else how many there are. */
function Clock({
  playT,
  unit,
  position,
  count,
}: {
  /** The replay's time, written. */
  playT: string | undefined;
  unit: "s" | "ms";
  /** The packet in view's place in the whole conversation, from 1. */
  position: number | undefined;
  count: number;
}) {
  const live = playT !== undefined;
  return (
    <span className="pk-ladder-clock" aria-hidden data-live={live ? "" : undefined}>
      {live ? (
        <>
          <small>T+</small>
          {playT}
          <small>{unit}</small>
        </>
      ) : position !== undefined ? (
        <>
          {pad2(position)}
          <small>/{count}</small>
        </>
      ) : (
        <>
          {count}
          <small>pkts</small>
        </>
      )}
    </span>
  );
}

function ReplayButton({
  playing,
  disabled,
  onToggle,
}: {
  playing: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      size="sm"
      tone="ghost"
      onClick={onToggle}
      aria-pressed={playing}
      disabled={disabled}
      title={
        playing ? "Pause the replay (Space)" : "Replay the conversation in capture order (Space)"
      }
    >
      {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
      {playing ? "Pause" : "Replay"}
    </Button>
  );
}

/** Under the bar of a long conversation: which packets are in the window, and Earlier and Later to move it. */
function WindowBar({
  view,
  count,
  shift,
}: {
  view: View;
  count: number;
  shift: (dir: -1 | 1) => void;
}) {
  return (
    <div className="pk-ladder-window">
      <span>
        Packets {view.start + 1}–{view.end} of {count.toLocaleString("en")}
      </span>
      <Button
        size="sm"
        tone="ghost"
        disabled={view.start === 0}
        onClick={() => shift(-1)}
        title="The packets before these"
      >
        <ChevronLeft aria-hidden />
        Earlier
      </Button>
      <Button
        size="sm"
        tone="ghost"
        disabled={view.end >= count}
        onClick={() => shift(1)}
        title="The packets after these"
      >
        Later
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}

/** The log's column heads, the wire's two ends among them. */
function Columns({ unit, roles }: { unit: "s" | "ms"; roles: readonly [string, string] }) {
  return (
    <div className="pk-ladder-cols" aria-hidden>
      <span className="pk-ladder-t">{`T+${unit}`}</span>
      <span />
      <span>Packet</span>
      <span className="pk-ladder-size">Size</span>
      <span className="pk-ladder-cols-ends">
        <span>{roles[0]}</span>
        <span>{roles[1]}</span>
      </span>
    </div>
  );
}

/** The diagram: shared by this pane and the comparison. */
export function LadderDiagram({
  model,
  capture,
  current,
  onPick,
  label,
  idPrefix,
  controls,
}: {
  model: LadderModel;
  capture: Capture;
  current?: number;
  onPick: (n: number) => void;
  label: string;
  idPrefix: string;
  /** Above the ends: the pane's own choice of conversation. */
  controls?: ReactNode;
}) {
  const full = model.arrows;
  const moves = useFxMoves();
  // A diagram nothing selects for (the comparison) keeps its own pick, so the packet clicked stays lit.
  const [ownPick, setOwnPick] = useState<number>();
  const cur = current ?? ownPick;

  const { view, setStart } = useLadderWindow(model, cur);
  const { arrows, chapters } = view;
  const windowed = full.length > WINDOW;
  const plan = useMemo(() => planRows(arrows, chapters, model.rtt), [arrows, chapters, model.rtt]);

  const at = arrows.findIndex((a) => a.n === cur);
  const chapter = at >= 0 ? chapterAt(chapters, at) : -1;
  const [hover, setHover] = useState<number>();
  // Replay carries on into the next window: set when it runs off the end of this one.
  const carryOn = useRef(false);

  const layerOf = useCallback(
    (n: number): Layer => {
      const p = capture.packets[n - 1];
      return p ? topLayer(p) : "link";
    },
    [capture],
  );
  const optionId = (n: number) => `${idPrefix}-pkt-${n}`;
  const headId = (k: number) => `${idPrefix}-ch-${k}`;
  // Times in ms, or in seconds on a conversation that runs ten or more.
  const secs = (full.at(-1)?.t ?? 0) >= 10;
  const timeText = (t: number) => (secs ? t.toFixed(3) : msText(t));

  const body = usePaneBody();
  const { geo, list, wire, rows, heads, setRow } = useRowGeometry(arrows, chapters, plan);
  const sticky = useRef<HTMLDivElement>(null);

  const pick = (n: number) => {
    setOwnPick(n);
    onPick(n);
  };
  // A pick by hand ends a replay: the person has taken over.
  const choose = (n: number) => {
    replay.stop();
    carryOn.current = false;
    pick(n);
  };
  // Stable handlers for the memoised rows and wire, reaching the latest state.
  const latest = useRef({ choose, focus: () => list.current?.focus({ preventScroll: true }) });
  latest.current.choose = choose;
  const onChoose = useCallback((n: number) => {
    latest.current.choose(n);
    latest.current.focus();
  }, []);

  useKeepInView({ at, start: view.start, rows, bar: sticky });

  const { ys } = geo;
  const topY = (ys[0] ?? 0) - (arrows[0]?.out ? 12 : plan.drop + 12);
  // The replay is over once its line is past where the last arrow lands.
  const endY = Math.max(0, ...ys.map((y, i) => y + (arrows[i]?.out ? plan.drop : 0))) + 6;
  const replay = useReplay({
    ys,
    endY,
    moves,
    onPass: (i) => {
      const n = arrows[i]?.n;
      if (n !== undefined) pick(n);
    },
    // The pane follows the line, keeping it two thirds of the way down what is in view.
    onFrame: (y) => {
      const scroller = body?.current;
      const top = list.current?.getBoundingClientRect().top;
      if (!scroller || top === undefined || !moves) return;
      const edge = scroller.getBoundingClientRect();
      const pos = top + y - edge.top;
      const want = edge.height * 0.66;
      if (pos > want) scroller.scrollTop += pos - want;
    },
    // More after this window: move on and carry on from its top.
    onEnd: () => {
      if (view.end >= full.length) return;
      carryOn.current = true;
      setStart(view.end);
    },
  });
  const playY = replay.y;
  // Carrying on into the next window, once its rows are measured.
  useEffect(() => {
    if (!carryOn.current || ys.length !== arrows.length || !ys.length) return;
    carryOn.current = false;
    replay.play(topY);
    body?.current?.scrollTo({ top: 0 });
  });

  // From the packet in view, or from the top when that was the last.
  const togglePlay = () =>
    replay.toggle(() => (at >= 0 && at < arrows.length - 1 ? (ys[at] ?? 0) - 1 : topY));

  const shift = (dir: -1 | 1) => {
    replay.stop();
    carryOn.current = false;
    setStart((s) => Math.max(0, Math.min(full.length - WINDOW, s + dir * WINDOW)));
  };

  // Moves past the window's edges reach the packets beyond it, and the window follows.
  const go = (i: number) => {
    const a = full[Math.max(0, Math.min(full.length - 1, view.start + i))];
    if (a) choose(a.n);
  };
  const down = () => go(at < 0 ? 0 : at + 1);
  const up = () => go(at < 0 ? 0 : at - 1);
  const onKeyDown = (e: KeyboardEvent) =>
    runKey(e, {
      j: down,
      ArrowDown: down,
      k: up,
      ArrowUp: up,
      Home: () => go(-view.start),
      End: () => go(full.length - 1 - view.start),
      PageDown: () => go(chapters[Math.max(0, chapter) + (at < 0 ? 0 : 1)]?.from ?? arrows.length),
      PageUp: () => {
        const first = chapters[chapter]?.from ?? 0;
        go(at > first ? first : (chapters[chapter - 1]?.from ?? -1));
      },
      " ": togglePlay,
    });

  const playT = playY === null ? undefined : timeAt(ys, arrows, playY);
  const futureFrom = playY === null ? undefined : ys.findIndex((y) => y > playY + 0.5);
  const cuts = useMemo(() => plan.rows.flatMap((r, i) => (r.gap?.cut ? [i] : [])), [plan]);
  const replaying = playY !== null && moves;
  const position = view.start + at + 1;

  return (
    <div className="pk-ladder" data-replay={playY !== null ? "" : undefined}>
      {controls}
      <Endpoints model={model} />
      <Figures model={model} />

      <div className="pk-ladder-sticky" ref={sticky}>
        <div className="pk-ladder-hud">
          <ReplayButton playing={replay.playing} disabled={full.length < 2} onToggle={togglePlay} />
          <LadderBuffer
            arrows={arrows}
            chapters={chapters}
            numbers={view.numbers}
            current={at}
            chapter={chapter}
            hover={hover}
            futureFrom={futureFrom === -1 ? arrows.length : futureFrom}
            layerOf={layerOf}
            onPick={(i) => {
              const a = arrows[i];
              if (a) choose(a.n);
            }}
            onHover={setHover}
          />
          <Clock
            playT={playT === undefined ? undefined : timeText(playT)}
            unit={secs ? "s" : "ms"}
            position={at >= 0 ? position : undefined}
            count={full.length}
          />
        </div>
        {windowed ? <WindowBar view={view} count={full.length} shift={shift} /> : null}
        <Columns unit={secs ? "s" : "ms"} roles={model.roles} />
      </div>

      <div
        className="pk-ladder-list"
        ref={list}
        role="listbox"
        tabIndex={0}
        aria-label={label}
        aria-activedescendant={at >= 0 ? optionId(arrows[at]?.n ?? 0) : undefined}
        aria-keyshortcuts="ArrowUp ArrowDown J K PageUp PageDown Home End Space"
        onKeyDown={onKeyDown}
        onPointerLeave={() => setHover(undefined)}
      >
        {chapters.map((c, k) => (
          <div
            key={`${view.start}:${c.from}`}
            role="group"
            aria-labelledby={headId(k)}
            className="pk-ladder-group"
          >
            <div
              className="pk-ladder-chapter"
              ref={(el) => {
                heads.current[k] = el;
              }}
              data-active={k === chapter ? "" : undefined}
            >
              <p className="pk-ladder-chapter-head">
                <span className="pk-ladder-chapter-n" aria-hidden>
                  {chapterNumber(view.numbers[k] ?? k)}
                </span>
                <span className="pk-ladder-chapter-title" id={headId(k)}>
                  {c.title}
                </span>
                <span className="pk-ladder-chapter-stat">{chapterStat(model, view, k)}</span>
              </p>
              <p className="pk-ladder-chapter-what">{c.what}</p>
            </div>
            {arrows.slice(c.from, c.to + 1).map((a, j) => {
              const i = c.from + j;
              const p = capture.packets[a.n - 1];
              const y = ys[i] ?? 0;
              return (
                <Row
                  key={a.n}
                  a={a}
                  i={i}
                  id={optionId(a.n)}
                  plan={plan.rows[i]}
                  layer={layerOf(a.n)}
                  size={p?.wireLength ?? 0}
                  flags={p?.analysis.map((x) => x.label).join(", ") || undefined}
                  showPeer={!!a.peer && (j === 0 || arrows[i - 1]?.peer !== a.peer)}
                  time={timeText(a.t)}
                  unit={secs ? "s" : "ms"}
                  current={i === at}
                  hover={a.n === hover}
                  future={playY !== null && y > playY + 0.5}
                  reached={playY !== null && y <= playY + 0.5 && y > replay.from}
                  setRef={setRow}
                  onChoose={onChoose}
                  onHover={setHover}
                />
              );
            })}
          </div>
        ))}

        <div className="pk-ladder-wire" ref={wire}>
          <LadderWire
            arrows={arrows}
            chapters={chapters}
            phases={view.phases}
            ys={ys}
            tops={geo.tops}
            width={geo.width}
            height={geo.height}
            drop={plan.drop}
            cuts={cuts}
            current={at}
            hover={hover}
            chapter={chapter}
            clipId={replaying ? `${idPrefix}-clip` : undefined}
            moves={moves}
            layerOf={layerOf}
            onPick={onChoose}
            onHover={setHover}
          />
          {replaying ? (
            <LadderFlight
              arrows={arrows}
              ys={ys}
              width={geo.width}
              height={geo.height}
              drop={plan.drop}
              playY={playY}
              layerOf={layerOf}
              clipId={`${idPrefix}-clip`}
            />
          ) : null}
        </div>
        {replaying ? (
          <div className="pk-ladder-now" style={{ insetBlockStart: playY }} aria-hidden />
        ) : null}
      </div>
    </div>
  );
}

/**
 * A packet's row: memoised, so a replay's frame or a hover re-renders only the rows whose state it changes. Named by
 * what it shows, with what the columns and the wire say read in around it: "Packet 4, sent at 25.3 ms: GET … 170 B".
 */
const Row = memo(function Row({
  a,
  i,
  id,
  plan,
  layer,
  size,
  flags,
  showPeer,
  time,
  unit,
  current,
  hover,
  future,
  reached,
  setRef,
  onChoose,
  onHover,
}: {
  a: Arrow;
  i: number;
  id: string;
  plan?: RowPlan;
  layer: Layer;
  size: number;
  flags?: string;
  showPeer: boolean;
  time: string;
  unit: string;
  current: boolean;
  hover: boolean;
  future: boolean;
  reached: boolean;
  setRef: (i: number, el: HTMLDivElement | null) => void;
  onChoose: (n: number) => void;
  onHover: (n: number) => void;
}) {
  const space = plan?.space ?? 0;
  return (
    <div
      id={id}
      ref={(el) => setRef(i, el)}
      role="option"
      aria-selected={current}
      className="pk-ladder-row"
      style={space ? { marginBlockStart: space } : undefined}
      data-layer={layer}
      data-flag={a.flagged ? "" : undefined}
      data-current={current ? "" : undefined}
      data-hover={hover ? "" : undefined}
      data-future={future ? "" : undefined}
      data-reached={reached ? "" : undefined}
      onClick={() => onChoose(a.n)}
      onPointerEnter={() => onHover(a.n)}
    >
      {plan?.gap ? (
        <span
          className="pk-ladder-gap"
          data-cut={plan.gap.cut ? "" : undefined}
          style={{ blockSize: space, insetBlockStart: -space }}
          aria-hidden
        >
          <span>{plan.gap.text}</span>
        </span>
      ) : null}
      <span className="pk-ladder-t">
        <span data-sr-only>
          Packet {a.n}, {a.out ? "sent" : "received"} at{" "}
        </span>
        {time}
        <span data-sr-only> {unit}:</span>
      </span>
      <span className="pk-ladder-dir" aria-hidden>
        {a.out ? "→" : "←"}
      </span>
      <span className="pk-ladder-what">
        <span className="pk-ladder-label">{a.label}</span>
        {/* Who it is to or from on a host's own traffic: said when it changes, not on every row. */}
        {showPeer ? (
          <span className="pk-ladder-peer">{a.peer}</span>
        ) : a.peer ? (
          <span data-sr-only>
            {a.out ? "to" : "from"} {a.peer}
          </span>
        ) : null}
        {a.encrypted ? <Lock className="pk-ladder-lock" aria-hidden /> : null}
      </span>
      <span className="pk-ladder-size">{size} B</span>
      {a.encrypted || flags ? (
        <span data-sr-only>
          {a.encrypted ? ", encrypted" : ""}
          {flags ? `. ${flags}` : ""}
        </span>
      ) : null}
    </div>
  );
});

/** The two ends, as the wire's lifelines have them: the capture point on the left. */
function Endpoints({ model }: { model: LadderModel }) {
  return (
    <div className="pk-ladder-ends">
      <p className="pk-ladder-end">
        <span className="live-caption">{model.roles[0]} · capture point</span>
        <span className="pk-ladder-addr">{model.left}</span>
      </p>
      <span className="pk-ladder-link" aria-hidden />
      <p className="pk-ladder-end" data-side="right">
        <span className="live-caption">{model.hostView ? "Peers" : model.roles[1]}</span>
        <span className="pk-ladder-addr">{model.right}</span>
      </p>
    </div>
  );
}

/** What the conversation comes to: the round trip, and when the request could leave and the answer began. */
function Figures({ model }: { model: LadderModel }) {
  const { arrows, rtt } = model;
  const timed = model.rttFrom === "handshake" && model.phases.length > 0;
  const req = timed ? arrows.find((a) => a.n === model.request) : undefined;
  const res = timed ? arrows.find((a) => a.n === model.response) : undefined;
  const took = (arrows.at(-1)?.t ?? 0) - (arrows[0]?.t ?? 0);
  return (
    <div className="pk-ladder-figures">
      {rtt ? (
        <Readout
          label={model.rttFrom === "acks" ? "Round trip · from ACKs" : "Round trip"}
          value={rtt * 1000}
          precision={rtt < 0.01 ? 2 : 1}
          unit="ms"
          size="sm"
        />
      ) : null}
      {req && rtt ? (
        <Readout
          label={`Request · after ${model.phases.length} RTT`}
          value={req.t * 1000}
          precision={1}
          unit="ms"
          size="sm"
        />
      ) : null}
      {res && rtt ? (
        <Readout
          label={`First byte · ${(res.t / rtt).toFixed(1)} RTT`}
          value={res.t * 1000}
          precision={1}
          unit="ms"
          size="sm"
        />
      ) : null}
      <Readout label="Packets" value={arrows.length} size="sm" tone="accent" />
      {!req ? (
        <Readout
          label="Duration"
          value={took >= 1 ? took : took * 1000}
          precision={took >= 1 ? 2 : 1}
          unit={took >= 1 ? "s" : "ms"}
          size="sm"
          tone="accent"
        />
      ) : null}
    </div>
  );
}

/**
 * A chapter's figures: its round trip when it is a handshake's (timed at the client), else how many packets over how
 * long, and how many of them TCP analysis flagged.
 */
function chapterStat(model: LadderModel, view: View, k: number): string {
  const c = view.chapters[k];
  if (!c) return "";
  const first = view.arrows[c.from];
  const last = view.arrows[c.to];
  const inIt = view.arrows.slice(c.from, c.to + 1);
  const phase = view.phases.find(
    (ph) => inIt.some((a) => a.n === ph.from) && inIt.some((a) => a.n === ph.to),
  );
  if (phase && model.rttFrom === "handshake") {
    const from = model.arrows.find((a) => a.n === phase.from);
    const to = model.arrows.find((a) => a.n === phase.to);
    if (from && to) return `1 RTT · ${ms(to.t - from.t)}`;
  }
  const count = c.to - c.from + 1;
  const took = (last?.t ?? 0) - (first?.t ?? 0);
  const flagged = inIt.filter((a) => a.flagged).length;
  return `${count} pkt${count === 1 ? "" : "s"}${count > 1 ? ` · ${span(took)}` : ""}${flagged ? ` · ${flagged} flagged` : ""}`;
}
