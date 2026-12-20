import {
  useEffect,
  useId,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { activeElementOf, elementById, layout, type KindRegistry } from "@jali/core/adapter";
import type { Layout, LayoutInput, Rect } from "@jali/core";
import { tabIndex, movement, cycleFocus } from "./keys";
import { restore, save } from "./preferences";

/** A panel keeps its React content mounted while another tab is shown. */
export type LitePanel = { title: string; content: ReactNode };
/** Options for the fixed-pane renderer. */
export interface LiteProps {
  /** Starting rows, columns and tabs. Change the React key for a new tree. */
  initial: LayoutInput;
  /** Each pane id maps to a title and mounted content. */
  panels: Record<string, LitePanel>;
  /** Optional localStorage key for sizes and selected tabs. */
  storageKey?: string;
  /** Minimum pane width in pixels before folding. Default 220. */
  minWidth?: number;
  /** Minimum pane height including the header. Default 120. */
  minHeight?: number;
  /** Maximum number of visible panes. Defaults to at least 8, or the initial pane count if larger. */
  paneCap?: number;
  /** Mirrors horizontal layout, dragging and keyboard navigation. Defaults to left to right. */
  dir?: "ltr" | "rtl";
}

const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;
const empty = /* @__PURE__ */ layout.tree.noFocus();
const position = ({ x, y, width, height }: Rect) => ({ left: x, top: y, width, height });
function groupsOf(panes: layout.PaneBox[]) {
  const groups = new Map<string, string[]>();
  for (const p of panes) {
    if (!p.stackId) continue;
    const ids = groups.get(p.stackId) ?? [];
    ids.push(p.id);
    groups.set(p.stackId, ids);
  }
  return groups;
}

function checkPanels(panes: layout.PaneBox[], panels: LiteProps["panels"]) {
  for (const p of panes) {
    if (!Object.hasOwn(panels, p.id) || !panels[p.id]!.title)
      throw new Error("LiteRoot needs a titled panel for " + p.id);
  }
}
type Drag = { pointer: number; start: number; before: Layout; preview: Layout };
/** A fixed set of panels with responsive folding, tabs and resizable splits. */
export function LiteRoot(props: LiteProps) {
  return <Surface key={props.storageKey} {...props} />;
}

function Surface({
  initial,
  panels,
  storageKey,
  minWidth = 220,
  minHeight = 120,
  paneCap,
  dir = "ltr",
}: LiteProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [state, setState] = useState<{ tree: Layout; selected?: string | undefined }>(() =>
    restore(initial, storageKey),
  );
  const [preview, setPreview] = useState<Layout>();
  const { tree, selected } = state;
  const returnTo = useRef<string | null>(null);
  useMeasure(() => {
    const el = root.current!;
    const doc = el.ownerDocument;
    const id = returnTo.current;
    returnTo.current = null;
    const active = activeElementOf(el);
    if (id && (!active || active === doc.body)) {
      const target = elementById(el, id);
      (target && !target.hidden
        ? target
        : el.querySelector<HTMLElement>(".jali-lite-body:not([hidden])")
      )?.focus();
    }
    for (const tab of el.querySelectorAll<HTMLElement>(
      ".jali-lite-bar button[aria-selected=true]",
    )) {
      const bar = tab.closest<HTMLElement>(".jali-lite-bar")!;
      const r = tab.getBoundingClientRect(),
        box = bar.getBoundingClientRect();
      if (r.left < box.left) bar.scrollLeft += r.left - box.left;
      else if (r.right > box.right) bar.scrollLeft += r.right - box.right;
    }
  }, [size, tree, selected, dir, paneCap, minWidth, minHeight]);
  useMeasure(() => {
    const el = root.current!;
    const measure = () => {
      const width = el.clientWidth,
        height = el.clientHeight;
      // A temporarily hidden host keeps the mounted panels and their local state.
      if (!width || !height) return;
      const active = activeElementOf(el);
      returnTo.current = el.contains(active)
        ? (active?.getAttribute("aria-controls") ?? null)
        : null;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  useMeasure(() => {
    drag.current = null;
    setPreview(undefined);
  }, [size, dir, paneCap, minWidth, minHeight]);
  function commit(next: Layout, id = selected) {
    setState({ tree: next, selected: id });
    save(storageKey, next, id);
  }
  // Updating editor content leaves the geometry alone.
  const projection = useMemo(() => {
    if (!size.width) return null;
    const nodes = layout.tree.panes(tree.root);
    const kinds: KindRegistry = Object.fromEntries(
      nodes.map((n) => [
        n.ref.kind,
        { kind: n.ref.kind, title: () => n.ref.kind, minWidth, minHeight },
      ]),
    );
    const ctx = {
      dir,
      fit: { ...size, gap: 12, kinds },
      paneCap: paneCap ?? Math.max(8, nodes.length),
    };

    const fitted = layout.refit(preview ?? tree, empty, ctx);
    const current = selected ? layout.reveal(fitted, selected, ctx) : fitted;
    const view = layout.resolve(current, empty, ctx);
    return { view, current, ctx, groups: groupsOf(view.panes) };
  }, [size, tree, minWidth, minHeight, paneCap, preview, selected, dir]);
  if (!projection) return <div className="jali-lite" ref={root} />;
  const { view, current, ctx, groups } = projection;
  checkPanels(view.panes, panels);
  const tabId = (id: string) => uid + "-tab-" + encodeURIComponent(id);
  const panelId = (id: string) => uid + "-panel-" + encodeURIComponent(id);
  function cancel() {
    drag.current = null;
    setPreview(undefined);
  }
  return (
    <div
      ref={root}
      className="jali-lite"
      dir={dir}
      onKeyDown={(e) => {
        if (e.key === "Escape" && drag.current) {
          cancel();
          e.preventDefault();
          return;
        }
        cycleFocus(e, view.panes, uid);
      }}
    >
      {view.panes
        .filter((p) => !p.hidden)
        .map((p) => {
          const ids = p.stackId ? groups.get(p.stackId)! : [p.id];
          const activate = (id: string) =>
            commit(layout.setActiveTab(current, p.stackId!, id, ctx), id);
          return (
            <div
              className="jali-lite-bar"
              key={"bar-" + (p.stackId ?? p.id)}
              style={{ ...position(p.rect), height: 38 }}
            >
              {!p.stackId ? (
                <strong>{panels[p.id]!.title}</strong>
              ) : (
                <div role="tablist" aria-label="Pane tabs">
                  {ids.map((id, i) => (
                    <button
                      key={id}
                      type="button"
                      id={tabId(id)}
                      role="tab"
                      aria-controls={panelId(id)}
                      aria-selected={id === p.id}
                      tabIndex={id === p.id ? 0 : -1}
                      onClick={() => activate(id)}
                      onKeyDown={(e) => {
                        const j = tabIndex(e.key, i, ids.length, dir === "rtl");
                        if (j < 0) return;
                        e.preventDefault();
                        const target = ids[j]!;
                        activate(target);
                        elementById(e.currentTarget, tabId(target))?.focus();
                      }}
                    >
                      {panels[id]!.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      {view.panes.map((p) => (
        <div
          key={"body-" + p.id}
          id={panelId(p.id)}
          className="jali-lite-body"
          hidden={!!p.hidden}
          // Fit around the pane being edited even before a tab was explicitly selected.
          onFocusCapture={() => {
            if (selected !== p.id) commit(tree, p.id);
          }}
          role={p.stackId ? "tabpanel" : "region"}
          tabIndex={0}
          aria-labelledby={p.stackId ? tabId(p.id) : undefined}
          aria-label={p.stackId ? undefined : panels[p.id]!.title}
          style={position({ ...p.rect, y: p.rect.y + 38, height: Math.max(0, p.rect.height - 38) })}
        >
          {panels[p.id]!.content}
        </div>
      ))}
      {view.dividers.map((d) => {
        const row = d.axis === "row";
        const first = d.neighbours?.[0].find((id) =>
          view.panes.some((p) => p.id === id && !p.hidden),
        );
        const reset = () => commit(layout.resetDivider(current, d.parentId, d.index, ctx));
        const coordinate = (e: { clientX: number; clientY: number }) =>
          row ? e.clientX * (dir === "rtl" ? -1 : 1) : e.clientY;
        return (
          <div
            key={"grip-" + d.parentId + ":" + d.index}
            className="jali-lite-grip"
            style={position(d.rect)}
            role="separator"
            tabIndex={0}
            aria-label={"Resize " + (first ? panels[first]!.title : "pane")}
            aria-controls={first ? panelId(first) : undefined}
            aria-orientation={row ? "vertical" : "horizontal"}
            aria-valuenow={Math.round(d.value)}
            aria-valuemin={Math.round(d.min)}
            aria-valuemax={Math.round(d.max)}
            aria-valuetext={Math.round(d.value) + " pixels"}
            onDoubleClick={reset}
            onKeyDown={(e) => {
              if (drag.current) {
                // Escape is handled by the root even when focus moves during a drag.
                return;
              }
              if (e.key === "Enter") {
                e.preventDefault();
                reset();
                return;
              }
              const delta = movement(e, d, dir === "rtl");
              if (delta !== undefined) {
                e.preventDefault();
                commit(layout.resizeDivider(current, d.parentId, d.index, delta, ctx));
              }
            }}
            onPointerDown={(e) => {
              if (e.button !== 0 || drag.current) return;
              e.preventDefault();
              e.currentTarget.focus();
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = {
                pointer: e.pointerId,
                start: coordinate(e),
                before: current,
                preview: current,
              };
            }}
            onPointerMove={(e) => {
              const a = drag.current;
              if (a?.pointer !== e.pointerId) return;
              a.preview = layout.resizeDivider(
                a.before,
                d.parentId,
                d.index,
                coordinate(e) - a.start,
                ctx,
              );
              setPreview(a.preview);
            }}
            onPointerUp={(e) => {
              const a = drag.current;
              if (a?.pointer === e.pointerId) {
                cancel();
                commit(a.preview);
              }
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.pointer === e.pointerId) cancel();
            }}
            onPointerCancel={(e) => {
              if (drag.current?.pointer === e.pointerId) cancel();
            }}
          />
        );
      })}
    </div>
  );
}
