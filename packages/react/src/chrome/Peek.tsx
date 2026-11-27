import { own } from "@jali/core/adapter";
import type { NodeId, ObjectRef, PaneNode } from "@jali/core";
import { useEffect, useMemo, useRef, useState } from "react";
import { useJaliIcons } from "../icons/context";
import { can, sameRef, type PaneReportPatch, type Presentation } from "@jali/core/adapter";
import { KindIcon } from "../pane/icons";
import { PaneBody, peekHost } from "../pane/PaneBody";
import { UnsavedMark } from "../pane/Unsaved";
import { useDerived, useEntriesOf, useStore, useUi } from "../state/react";
import { useKeymap } from "../state/hydrated";
import { ICON } from "../icons/sized";
import { useLandmarkName } from "../a11y/landmark";

const PEEK_WIDTH = 480;

const NONE: NodeId[] = [];
const sameIds = (a: NodeId[], b: NodeId[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Which object the sheet shows, as a number that changes only when it shows another one by `sameRef` (a ref read back
 * with its params in another order is the same object), or opens or closes. What belongs to one object (its content,
 * the title it gave) is keyed by it.
 */
function useShown(ref: ObjectRef | undefined): number {
  const [held, setHeld] = useState({ ref, n: 0 });
  if (held.ref === ref || sameRef(held.ref, ref)) return held.n;
  const next = { ref, n: held.n + 1 };
  // Updated while rendering, as React allows for a value worked out from the previous render's.
  setHeld(next);
  return next.n;
}

type Store = ReturnType<typeof useStore>;

/** The peek's object and the room it opens in. */
function usePeekUi() {
  const ref = useUi((s) => s.view.peek);
  const areaW = useUi((s) => s.area.width);
  // Re-rendered when the peek moves to another pane's object, or the page's mode changes, so the answer is current.
  useUi((s) => s.peekSource);
  useUi((s) => s.page?.mode);
  return { ref, areaW };
}

/** The sheet's own content may name its object (useTitle), for this object only: a new object starts unnamed. */
function usePeekHost(store: Store, shows: number) {
  const [ownTitle, setOwnTitle] = useState<{ shows: number; title: string | null }>();
  const host = useMemo(() => {
    const base = peekHost(store);
    const titles = new Map<string, { seq: number; title: string }>();
    return {
      ...base,
      // Merged as a pane's are: the last caller in order that gives one.
      report: (caller: string, seq: number, patch: PaneReportPatch | null) => {
        if (patch && !Object.hasOwn(patch, "title")) return;
        const title = patch?.title;
        if (title) titles.set(caller, { seq: titles.get(caller)?.seq ?? seq, title });
        else titles.delete(caller);
        const last = [...titles.values()].sort((a, b) => a.seq - b.seq).at(-1);
        setOwnTitle({ shows, title: last?.title ?? null });
      },
    };
  }, [store, shows]);
  return { host, ownTitle };
}

/**
 * The panes showing the sheet's object, in tree order: it stands for them, and hears what they report and no other
 * pane's. Compared item by item, so the list is the same value until a pane starts or stops showing it.
 */
function usePeekReports(store: Store, ref: ObjectRef | undefined) {
  const ids = useDerived(
    (): NodeId[] =>
      ref
        ? store
            .model()
            .panes.filter((p) => sameRef(p.ref, ref))
            .map((p) => p.id)
        : NONE,
    sameIds,
    [store, ref],
  );
  const attributes = useEntriesOf((s) => s.paneAttributes, ids);
  const unsaved = useEntriesOf((s) => s.unsaved, ids);
  const titles = useEntriesOf((s) => s.titles, ids);
  const first = <T,>(record: Readonly<Record<NodeId, T>>) =>
    own(
      record,
      ids.find((id) => Object.hasOwn(record, id)),
    );
  return {
    // It carries the data-* attributes of the first of them that set some;
    marks: first(attributes),
    // has unsaved work while one of them does;
    dirty: ids.some((id) => Object.hasOwn(unsaved, id)),
    // and is named by the first that named it from its data (useTitle), when the sheet's own content has not.
    named: first(titles),
  };
}

/** Observes (never takes) the last input, so only a pointer-opened peek animates. */
function useOpenedBy() {
  const openedBy = useRef<"pointer" | "keyboard">("keyboard");
  useEffect(() => {
    const onDown = () => (openedBy.current = "pointer");
    const onKey = () => (openedBy.current = "keyboard");
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);
  return openedBy;
}

/** Its own content's useTitle first, then a pane's showing the same object, then the kind's. */
const peekTitle = (
  store: Store,
  ref: ObjectRef,
  shows: number,
  own: { shows: number; title: string | null } | undefined,
  named: string | undefined,
) => (own?.shows === shows ? own.title : null) ?? named ?? store.env.kinds.title(ref);

/** The sheet's buttons: open beside, where it may, and close. */
function PeekActions(props: {
  store: Store;
  canPin: boolean;
  icon: ReturnType<typeof useJaliIcons>;
  keymap: ReturnType<typeof useKeymap>;
}) {
  const { store, icon, keymap } = props;
  const { actions } = store;
  const t = store.messages.peek;
  return (
    <div className="jali-pane-actions">
      {/* Not where the pane it came from doesn't allow `open`, nor in a curated page's Single view. */}
      {props.canPin ? (
        <button
          type="button"
          className="jali-text-btn"
          onClick={() => actions.openPeekBeside()}
          title={t.openBeside}
        >
          <icon.openBeside {...ICON.header} aria-hidden /> {t.openBeside}
        </button>
      ) : null}
      <button
        type="button"
        className="jali-icon-btn"
        onClick={() => actions.closePeek()}
        aria-label={t.close}
        title={t.closeTip(keymap.format([{ key: "Escape" }]))}
      >
        <icon.close {...ICON.header} aria-hidden />
      </button>
    </div>
  );
}

/** A sheet over the right of main. Not part of the tree; the list stays usable. Animates only on pointer open. */
export function Peek({ presentation }: { presentation: Presentation }) {
  const icon = useJaliIcons();
  const store = useStore();
  const landmarkName = useLandmarkName();
  const keymap = useKeymap();
  const { ref, areaW } = usePeekUi();
  // Open beside's own answer: a peek open, a pane it may open from, and a layout to open in (not Single view).
  const canPin = can(store, "openPeekBeside").ok;
  const shows = useShown(ref);
  const { host, ownTitle } = usePeekHost(store, shows);
  const { marks, dirty, named } = usePeekReports(store, ref);
  const openedBy = useOpenedBy();
  if (!ref) return null;
  // The sheet's content is not a pane in the layout: it has a node of its own, outside the tree.
  const node: PaneNode = { id: "peek", type: "pane", size: { weight: 1 }, ref };
  const title = peekTitle(store, ref, shows, ownTitle, named);
  const t = store.messages.peek;
  return (
    <aside
      {...marks}
      className={`jali-peek${openedBy.current === "pointer" ? " is-animated" : ""}`}
      style={{ width: presentation === "single" ? "100%" : Math.min(PEEK_WIDTH, areaW) }}
      role="complementary"
      aria-label={landmarkName(t.label(title))}
      data-testid="peek"
    >
      <header className="jali-peek-header">
        <div className="jali-pane-title">
          <KindIcon kind={ref.kind} />
          <h2>{title}</h2>
          {dirty ? <UnsavedMark labelled /> : null}
          <span className="jali-peek-label">{t.badge}</span>
        </div>
        <PeekActions store={store} canPin={canPin} icon={icon} keymap={keymap} />
      </header>
      <div className="jali-pane-content">
        <div className="jali-pane-content-inner">
          <PaneBody key={shows} node={node} host={host} paused={false} focused={false} inPeek />
        </div>
      </div>
    </aside>
  );
}
