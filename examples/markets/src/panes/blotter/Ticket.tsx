/**
 * The order ticket. Its draft is pane state (kept through folds, tabs and reloads), and while it holds a quantity or
 * a price that hasn't been sent, it reports unsaved work, so nothing takes it away without asking (workspace/
 * unsent.ts). "Buy LMNA" from a quote or ⌘K arrives through the ticket's inbox (model/ticket.ts). ⌘↵ sends it.
 */
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { keyHint } from "jali-layout";
import { useCommands, usePane, usePaneState, useUnsaved } from "jali-layout/react";
import { isRecord, text, useStore } from "@jali-examples/shared/store";
import { facts } from "../../market/classes";
import { useQuote } from "../../market/react";
import type { Instrument, Quote, Side } from "../../market/types";
import { inUsd, notional, type OrderType } from "../../model/ledger";
import { parseOrderType, parseSide } from "../../model/ledger-kept";
import type { TicketInbox, TicketRequest } from "../../model/ticket";
import { useServices } from "../../services";
import * as f from "../../ui/format";
import { Segmented } from "../../ui/molecules/Segmented";

interface Draft {
  symbol: string;
  side: Side;
  qty: string;
  type: OrderType;
  limit: string;
}
const BLANK: Draft = { symbol: "", side: "buy", qty: "", type: "market", limit: "" };

/** A draft kept in pane state, as read back: every field of the right kind, or a blank ticket. */
const parseDraft = (v: unknown): Draft | undefined => {
  if (!isRecord(v)) return undefined;
  const symbol = text(v.symbol);
  const side = parseSide(v.side);
  const qty = text(v.qty);
  const type = parseOrderType(v.type);
  const limit = text(v.limit);
  return symbol !== undefined && side && qty !== undefined && type && limit !== undefined
    ? { symbol, side, qty, type, limit }
    : undefined;
};

/** After Jali has moved focus into the pane it just revealed: then into the quantity. */
const FOCUS_AFTER_REVEAL_MS = 150;

/**
 * "Buy LMNA" from the ticket's inbox: `onRequest` takes each request once, and then `focus` gets the focus, once Jali
 * has moved it into the pane it revealed. The count of requests taken keeps the wait going after the inbox empties.
 */
function useTicketRequests(
  ticket: TicketInbox,
  onRequest: (r: TicketRequest) => void,
  focus: RefObject<HTMLElement | null>,
) {
  const request = useStore(ticket, (r) => r);
  const [requests, setRequests] = useState(0);
  const take = useRef(onRequest);
  take.current = onRequest;
  useEffect(() => {
    const taken = request && ticket.take();
    if (!taken) return;
    take.current(taken);
    setRequests((n) => n + 1);
  }, [request, ticket]);
  useEffect(() => {
    if (!requests) return;
    const t = setTimeout(() => focus.current?.focus(), FOCUS_AFTER_REVEAL_MS);
    return () => clearTimeout(t);
  }, [requests, focus]);
}

/** What the order comes to: the instrument, the side of the touch it would take, and about how much in dollars. */
function TicketEstimate({
  inst,
  q,
  side,
  touch,
  value,
}: {
  inst: Instrument | undefined;
  q: Quote | null;
  side: Side;
  touch: number;
  value: number;
}) {
  if (!inst) return <span className="ticket-est">Choose an instrument</span>;
  if (!q) return <span className="ticket-est">{`${inst.name} · price not known yet`}</span>;
  return (
    <span className="ticket-est">
      {inst.name} · {side === "buy" ? "ask" : "bid"}{" "}
      <span className="num">{f.price(inst, touch)}</span>
      {value ? (
        <>
          {" "}
          · about <span className="num">{f.dollars(value)}</span>
        </>
      ) : null}
    </span>
  );
}

/** The draft's numbers: its quantity (commas and spaces allowed) and its limit. */
const numbersOf = (d: Draft) => ({
  qty: Number(d.qty.replace(/[,\s_]/g, "")),
  limit: Number(d.limit),
});

/** What the order would come to: the side of the touch it takes, and its value in dollars (0 while not known). */
function estimateOf(d: Draft, inst: Instrument | undefined, q: Quote | null) {
  const { qty, limit } = numbersOf(d);
  const touch = q ? (d.side === "buy" ? q.ask : q.bid) : 0;
  const price = d.type === "limit" ? limit : touch;
  const value = inst && qty > 0 && price > 0 ? inUsd(inst, notional(inst, qty, price), price) : 0;
  return { touch, value };
}

/** The words the app's question shows before a change loses the draft (workspace/unsent.ts, shell/Question.tsx). */
const unsentWords = (d: Draft) =>
  (d.qty !== "" || d.limit !== "") &&
  `an unsent order to ${d.side} ${d.qty || "some"} ${d.symbol || "of an instrument"}`;

/** The ticket's fields: the instrument (any that trades), the quantity in its unit, and a limit order's price. */
function TicketFields({
  draft,
  set,
  inst,
  q,
  qtyRef,
}: {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  inst: Instrument | undefined;
  q: Quote | null;
  qtyRef: RefObject<HTMLInputElement | null>;
}) {
  const { market } = useServices();
  return (
    <>
      <div className="ticket-fields">
        <label>
          <span>Instrument</span>
          <input
            value={draft.symbol}
            onChange={(e) => set({ symbol: e.target.value.toUpperCase().trim() })}
            list="markets-symbols"
            placeholder="Symbol"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <label>
          <span>Quantity{inst ? ` (${f.unit(inst)})` : ""}</span>
          <input
            ref={qtyRef}
            value={draft.qty}
            onChange={(e) => set({ qty: e.target.value })}
            inputMode="numeric"
            placeholder="0"
          />
        </label>
        {draft.type === "limit" ? (
          <label>
            <span>Limit</span>
            <input
              value={draft.limit}
              onChange={(e) => set({ limit: e.target.value })}
              inputMode="decimal"
              placeholder={q ? String(draft.side === "buy" ? q.bid : q.ask) : ""}
            />
          </label>
        ) : null}
      </div>
      <datalist id="markets-symbols">
        {market.instruments
          .filter((i) => facts(i).tradable)
          .map((i) => (
            <option key={i.symbol} value={i.symbol}>
              {i.name}
            </option>
          ))}
      </datalist>
    </>
  );
}

interface Result {
  ok: boolean;
  text: string;
}

/** What became of the last order sent: a status, or an alert when the book refused it. */
const TicketResult = ({ result }: { result: Result }) => (
  <p
    className="ticket-result"
    role={result.ok ? "status" : "alert"}
    data-ok={result.ok ? "" : undefined}
  >
    {result.text}
  </p>
);

export function Ticket() {
  const { trading, ticket, market } = useServices();
  const [draft, setDraft] = usePaneState<Draft>("draft", BLANK, { parse: parseDraft });
  const [result, setResult] = useState<Result | null>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const inst = market.instrument(draft.symbol);
  const q = useQuote(draft.symbol, usePane().paused);

  // "Buy LMNA" fills in the instrument and side, and keeps any quantity already typed; then the quantity has focus.
  useTicketRequests(
    ticket,
    (taken) => {
      setDraft((d) => ({ ...d, symbol: taken.symbol, side: taken.side }));
      setResult(null);
    },
    qtyRef,
  );

  const set = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setResult(null);
  };
  const { qty, limit } = numbersOf(draft);
  const unsent = unsentWords(draft);
  useUnsaved(unsent);
  const { touch, value } = estimateOf(draft, inst, q);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const limitOrder = draft.type === "limit";
    const order = trading.submit({
      symbol: draft.symbol,
      side: draft.side,
      qty,
      type: draft.type,
      limit: limitOrder ? limit : undefined,
    });
    if ("error" in order) return setResult({ ok: false, text: order.error });
    setDraft({ ...BLANK, symbol: draft.symbol, side: draft.side });
    const filled = order.status === "filled";
    setResult({
      ok: true,
      text: filled
        ? `${f.SIDE[draft.side].past} ${f.size(qty)} ${draft.symbol}.`
        : `Working: ${draft.side} ${f.size(qty)} ${draft.symbol} at ${draft.limit}.`,
    });
  };
  const clear = () => {
    setDraft(BLANK);
    setResult(null);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault(); // claimed: ⌘↵ sends the order
    submit();
  };

  useCommands([
    {
      id: "submit",
      title: "Send order",
      keys: keyHint("Mod+Enter"),
      disabled: inst && qty > 0 ? false : "Choose an instrument and a quantity",
      run: () => submit(),
    },
    {
      id: "clear",
      title: "Clear ticket",
      disabled: unsent || draft.symbol ? false : "The ticket is empty",
      run: clear,
    },
  ]);

  return (
    <form
      className="ticket"
      aria-label="Order ticket"
      onSubmit={submit}
      onKeyDown={onKeyDown}
      data-side={draft.side}
    >
      <div className="ticket-row">
        <Segmented
          label="Side"
          className="ticket-side"
          value={draft.side}
          onChange={(side) => set({ side })}
          options={[
            { value: "buy", label: f.SIDE.buy.verb },
            { value: "sell", label: f.SIDE.sell.verb },
          ]}
        />
        <Segmented
          label="Order type"
          value={draft.type}
          onChange={(type) => set({ type })}
          options={[
            { value: "market", label: "Market" },
            { value: "limit", label: "Limit" },
          ]}
        />
      </div>
      <TicketFields draft={draft} set={set} inst={inst} q={q} qtyRef={qtyRef} />
      <div className="ticket-foot">
        <TicketEstimate inst={inst} q={q} side={draft.side} touch={touch} value={value} />
        <button type="button" className="btn btn-quiet" onClick={clear}>
          Clear
        </button>
        <button type="submit" className={`btn btn-${draft.side}`}>
          {f.SIDE[draft.side].verb} <kbd>{keyHint("Mod+Enter")}</kbd>
        </button>
      </div>
      {result ? <TicketResult result={result} /> : null}
    </form>
  );
}
