/**
 * A pane's face: what stands for it wherever Jali shows it (its frame's title, its tab, the overflow and folded menus,
 * the switcher, a shelf chip, the peek, the discard question). Each shows the same things the pane reports: its title
 * (its own, from `useTitle`, else its kind's or its role's), unsaved work, what it is doing, and its `data-*`
 * attributes; and the same icon (its role's on a curated page, else its kind's). One read, one icon and one set of
 * marks, so no place reads them its own way.
 *
 * One subscription per pane, compared entry by entry: a part that shows pane A renders again for A's reports and for
 * no other pane's (DECISIONS, 21 Nov: re-render only what shows that pane; tests/render-counts.test.tsx).
 */
import type { NodeId, PaneActivity, PaneNode } from "@jali/core";
import {
  own,
  viewOf,
  titleOf,
  type JaliStore,
  type PaneAttributes,
  type UiState,
} from "@jali/core/adapter";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { useStore, type ReactJaliStore } from "../state/context";
import { multiplexStore, shallow, useEntriesOf, useUi } from "../state/select";
import { ICON } from "../icons/sized";
import { Activity } from "./Activity";
import { KindIcon } from "./icons";
import { UnsavedMark } from "./Unsaved";

export interface PaneFace {
  /** Its title: its role's on a curated page, else the one its content gave (`useTitle`), else its kind's. */
  title: string;
  /** The title its content gave, else its kind's: what it shows beside a role's name. */
  shows: string;
  /** The title its content gave (`useTitle`), if it gave one. */
  named: string | undefined;
  /** The short title its content gave beside it (`useTitle(title, { short })`), for a narrow tab. */
  short: string | undefined;
  /** Its unsaved work, in its own words (`useUnsaved`), if it has some. */
  unsaved: string | undefined;
  /** What it is doing (`useActivity`), unless idle. */
  activity: PaneActivity | undefined;
  /** The `data-*` attributes it set from its data (`usePaneAttributes`), to spread on what stands for it. */
  attributes: PaneAttributes | undefined;
}

/** What one pane reports, read from the state's per-pane records. */
const reportsOf = (s: UiState, id: NodeId) => ({
  title: own(s.titles, id),
  short: own(s.shortTitles, id),
  unsaved: own(s.unsaved, id),
  activity: own(s.activity, id),
  attributes: own(s.paneAttributes, id),
});

type Reports = ReturnType<typeof reportsOf>;

function faceOf(env: Parameters<typeof titleOf>[0], node: PaneNode, r: Reports): PaneFace {
  const live = r.title === undefined ? undefined : { [node.id]: r.title };
  return {
    title: titleOf(env, node, live),
    shows: r.title ?? env.kinds.title(node.ref),
    named: r.title,
    short: r.short,
    unsaved: r.unsaved,
    activity: r.activity,
    attributes: r.attributes,
  };
}

interface FaceCache {
  s: UiState;
  id: NodeId;
  r: Reports;
}

const sameReportMaps = (a: UiState, b: UiState) =>
  a === b ||
  (a.titles === b.titles &&
    a.shortTitles === b.shortTitles &&
    a.unsaved === b.unsaved &&
    a.activity === b.activity &&
    a.paneAttributes === b.paneAttributes);

const reportSubs = new WeakMap<JaliStore, (on: () => void) => () => void>();

function reportSubscribeOf(store: JaliStore) {
  let sub = reportSubs.get(store);
  if (!sub) {
    let last: UiState | null = null;
    sub = multiplexStore(store, () => {
      const next = store.get();
      const changed = last === null || !sameReportMaps(last, next);
      last = next;
      return changed;
    });
    reportSubs.set(store, sub);
  }
  return sub;
}

/** Pane `node`'s face, re-rendering when what it reports changes, and for no other pane's. */
export function usePaneFace(node: PaneNode): PaneFace {
  const store = useStore();
  const id = node.id;
  const last = useRef<FaceCache | null>(null);
  const read = () => {
    const s = store.get();
    const was = last.current;
    if (was && was.id === id && sameReportMaps(was.s, s)) {
      was.s = s;
      return was.r;
    }
    const next = reportsOf(s, id);
    const r = was && was.id === id && shallow(was.r, next) ? was.r : next;
    last.current = { s, id, r };
    return r;
  };
  const r = useSyncExternalStore(reportSubscribeOf(store), read, read);
  // The same object while they are the same: a frame's context and a tab's effects depend on it.
  return useMemo(() => faceOf(store.env, node, r), [store, node, r]);
}

/**
 * The faces of the panes `ids`, as a function of a pane's node: for a list of panes (the overflow menu, the shelf,
 * the peek's panes). It re-renders when one of theirs changes, and for no other pane's.
 */
export function usePaneFaces(ids: readonly NodeId[]): (node: PaneNode) => PaneFace {
  const store = useStore();
  const titles = useEntriesOf((s) => s.titles, ids);
  const shortTitles = useEntriesOf((s) => s.shortTitles, ids);
  const unsaved = useEntriesOf((s) => s.unsaved, ids);
  const activity = useEntriesOf((s) => s.activity, ids);
  const attributes = useEntriesOf((s) => s.paneAttributes, ids);
  return useMemo(() => {
    const all = { titles, shortTitles, unsaved, activity, paneAttributes: attributes } as UiState;
    return (node: PaneNode) => faceOf(store.env, node, reportsOf(all, node.id));
  }, [store, titles, shortTitles, unsaved, activity, attributes]);
}

/** The view the pane is in a curated page, if it is one. */
export function paneView(store: ReactJaliStore, page: boolean, node: PaneNode) {
  const definition = store.env.page;
  return page && node.role && definition ? viewOf(definition, node.role) : undefined;
}

/** A pane's icon at one of Jali's places (`ICON`): its view's while a curated page shows it as one, else its kind's. */
export function PaneIcon({ node, at }: { node: PaneNode; at: keyof typeof ICON }) {
  const store = useStore();
  const page = useUi((s) => !!s.page, undefined, !!store.env.page);
  const view = paneView(store, page, node);
  return view ? (
    <view.icon {...ICON[at]} aria-hidden />
  ) : (
    <KindIcon kind={node.ref.kind} {...ICON[at]} />
  );
}

/**
 * A pane's marks after its title: its unsaved mark, then what it is doing. `labelled`: the unsaved mark says so itself
 * (a lone pane's title); elsewhere the element it sits on says it (a tab's or chip's description). `shape`: the
 * shelf's marks (a shape as well as a colour).
 */
export function PaneMarks({
  face,
  labelled = false,
  shape = false,
}: {
  face: Pick<PaneFace, "unsaved" | "activity">;
  labelled?: boolean;
  shape?: boolean;
}) {
  return (
    <>
      {face.unsaved ? <UnsavedMark labelled={labelled} /> : null}
      <Activity activity={face.activity} shape={shape} />
    </>
  );
}
