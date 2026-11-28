/**
 * Find a place to stay, eat or see, in Bangkok or in Phuket: by category, by name, near the selected place or the
 * day's centre, and under a price (filters.ts). Distances are only ever measured within the city shown. The filters
 * are the pane's own state (`usePaneState`), so they survive a fold, a tab and a reload. The results show on the map
 * while this pane is on screen.
 */
import { useEffect, useId, useRef, type RefObject } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { oneOf, optional, type NodeId, type PaneCommand } from "jali-layout";
import { definePane, useCommands, usePaneState, type PaneProps } from "jali-layout/react";
import { usePlan, useServices, type Results } from "../../state/services";
import { idOrNull } from "../../state/saved";
import { CITIES, CITY } from "../../trip/cities";
import { offerOf, offerTitle } from "../../trip/offer";
import { placeById, type Place } from "../../trip/places";
import { standingOf, type Plan } from "../../trip/plan";
import { useCursorList, type CursorList, type ListAction } from "../../ui/lib/cursor-list";
import { Empty } from "../../ui/atoms/empty";
import { KIND, placeRef } from "../../workspace/refs";
import { useMapDay, useMoves, useSelectedPlace } from "../../workspace/use-hub";
import { ExploreFilters } from "./explore-filters";
import {
  otherCity,
  PRESET_FILTERS,
  readFilters,
  startFilters,
  type ExploreCategory,
  type Filters,
  type Result,
} from "./filters";
import { ResultRow } from "./result-row";
import { useResults } from "./use-results";
import "./explore.css";

const exploreParams = { category: optional(oneOf("sight", "food", "stay")) };

/** The results, for the map to show while this pane is on screen; taken back when it is hidden or closes. */
function usePublishResults(pane: NodeId, ids: readonly string[], paused: boolean, inPeek: boolean) {
  const { results } = useServices();
  useEffect(() => {
    if (inPeek) return;
    const mine = (r: Results | null) => (r?.pane === pane ? null : r);
    if (paused) {
      results.set(mine);
      return;
    }
    results.set({ pane, ids });
    return () => results.set(mine);
  }, [ids, paused, pane, results, inPeek]);
}

/** What the cursor's place can do, each a key and a ⌘K command, said with the place's name. */
function placeActions(
  cur: Place | null,
  plan: Plan,
  run: { offer: () => void; peek: () => void },
): ListAction[] {
  const pick = cur ? false : "Pick a place first";
  return [
    {
      id: "add",
      title: cur ? offerTitle(offerOf(plan, cur), cur) : "Add to a day…",
      keys: ["A"],
      disabled: pick,
      run: run.offer,
    },
    {
      id: "peek",
      title: cur ? `Peek at ${cur.name}` : "Peek",
      keys: ["Space"],
      disabled: pick,
      run: run.peek,
    },
  ];
}

/** The filters' own commands in ⌘K: the presets, and the other city. */
function filterCommands(filters: Filters, set: (patch: Partial<Filters>) => void): PaneCommand[] {
  const other = otherCity(filters.city);
  return [
    { id: "stays", title: "Explore stays", run: () => set(PRESET_FILTERS.stays()) },
    { id: "food", title: "Explore food nearby", run: () => set(PRESET_FILTERS.food(filters)) },
    { id: "city", title: `Explore ${CITY[other].name}`, run: () => set({ city: other }) },
    { id: "clear", title: "Clear the filters", run: () => set(PRESET_FILTERS.clear()) },
  ];
}

/** The filters, kept in the pane's state; a new pane starts in the city of whatever is selected, else the first. */
function useFilters(current: string | null, category: ExploreCategory | undefined) {
  const startCity = (current && placeById(current)?.city) || CITIES[0]!;
  const [filters, setFilters] = usePaneState<Filters>(
    "filters",
    startFilters(startCity, category),
    {
      parse: readFilters,
    },
  );
  const set = (patch: Partial<Filters>) => setFilters((x) => ({ ...x, ...patch }));
  return [filters, set] as const;
}

/**
 * The results, each a button with the add button beside it, never inside it: one Tab stop for the list (the
 * cursor's row), the arrows and J/K between rows, and A to add (the + is for the pointer).
 */
function ResultList({
  rows,
  list,
  listRef,
  hint,
  cursor,
  current,
  onAdd,
}: {
  rows: readonly Result[];
  list: CursorList<string>;
  listRef: RefObject<HTMLUListElement | null>;
  hint: string;
  cursor: string | null;
  /** The place selected on the map. */
  current: string | null;
  onAdd: (p: Place) => void;
}) {
  const plan = usePlan();
  if (!rows.length)
    return (
      <Empty title="Nothing matches">Try a wider distance, any price, or another category.</Empty>
    );
  return (
    <ul
      ref={listRef}
      className="results"
      aria-label="Places"
      aria-describedby={hint}
      {...list.listProps}
    >
      {rows.map((r) => (
        <ResultRow
          key={r.p.id}
          result={r}
          standing={standingOf(plan, r.p.id)}
          offer={offerOf(plan, r.p)}
          cursor={r.p.id === cursor}
          selected={r.p.id === current}
          row={list.row(r.p.id)}
          onAdd={() => onAdd(r.p)}
        />
      ))}
    </ul>
  );
}

/**
 * The results as a list with a cursor (kept in the pane's state, on a place the results still have): moving selects
 * the place everywhere, Enter shows it, A offers it to the plan and Space peeks.
 */
function useResultCursor(
  rows: readonly Result[],
  ids: readonly string[],
  pane: NodeId,
  peek: PaneProps["peek"],
) {
  const moves = useMoves();
  const plan = usePlan();
  const [cursor, setCursor] = usePaneState<string | null>("cursor", null, { parse: idOrNull });
  const cur = (cursor && rows.find((r) => r.p.id === cursor)?.p) || null;
  const list = useCursorList({
    items: ids,
    cursor: cur?.id ?? null,
    onMove: (id) => {
      setCursor(id);
      moves.select(id, { from: pane });
    },
    onOpen: (id) => moves.select(id, { from: pane, open: true }),
    keepInView: true,
    // Each action's keys do nothing while it is disabled, so these run only with a place under the cursor.
    actions: placeActions(cur, plan, {
      offer: () => moves.offer(cur!),
      peek: () => peek(placeRef(cur!.id)),
    }),
  });
  return { cur, list };
}

function ExplorePane({ params, node, paused, peek, inPeek }: PaneProps<typeof exploreParams>) {
  const moves = useMoves();
  const plan = usePlan();
  const current = useSelectedPlace();
  const mapDay = useMapDay();
  const [filters, set] = useFilters(current, params.category);
  const listRef = useRef<HTMLUListElement>(null);
  const hint = useId();

  const { near, anchor, rows, ids } = useResults(filters, current, mapDay, plan);
  usePublishResults(node.id, ids, paused, inPeek);

  const { cur, list } = useResultCursor(rows, ids, node.id, peek);

  useCommands(inPeek ? [] : [...list.commands, ...filterCommands(filters, set)]);

  return (
    <div className="pane-body explore">
      <ExploreFilters
        filters={filters}
        set={set}
        count={rows.length}
        near={near}
        anchor={anchor}
        listRef={listRef}
      />
      <ResultList
        rows={rows}
        list={list}
        listRef={listRef}
        hint={hint}
        cursor={cur?.id ?? null}
        current={current}
        onAdd={moves.offer}
      />
      <p id={hint} className="sr-only">
        Up and down arrows move between places. A adds the place to a day, or stays there. Enter
        opens it. Space peeks.
      </p>
    </div>
  );
}

export const explore = definePane(KIND.explore, {
  params: exploreParams,
  title: ({ category }) =>
    category === "stay" ? "Find a stay" : category === "food" ? "Find food" : "Explore",
  icon: MagnifyingGlassIcon,
  width: { min: 300, comfortable: 360, max: 480 },
  height: { min: 320 },
  holdWhileResizing: true,
  Component: ExplorePane,
});
