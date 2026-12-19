import { flushSync } from "react-dom";
import {
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  storeOf,
  keepPaneFocus,
  paneDomId,
  watchMeasure,
  type AnyJali,
  type PaneOf,
} from "@jali/core/adapter";

/** The host renders each pane and supplies any actions beyond switching panes. */
export interface CompactProps {
  jali: AnyJali;
  label: string;
  children: (pane: PaneOf) => ReactNode;
}

const useMount = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A responsive workspace with a roving pane selector and the full instance action API. */
export function CompactRoot({ jali, label, children }: CompactProps) {
  const desk = useRef<HTMLDivElement>(null);
  const store = storeOf(jali);
  const { view, announcement, dir } = useSyncExternalStore(store.subscribe, store.get, store.get);
  const list = jali.model().panes;
  const focused = useRef(view.focused);
  const uid = useId();
  const scope = store.dom.id === "jali" ? "jali-" + uid.replace(/[^\w-]/g, "") : store.dom.id;
  useMount(() => {
    const el = desk.current!;
    const previous = store.dom.port;
    const base = store.dom.id;
    store.dom.id = scope;
    store.dom.use({ ...previous, inPane: (node) => el.contains(node) });
    store.dom.attach(el);
    focused.current = store.get().view.focused;
    const stop = jali.start();
    const off = watchMeasure(store, el);
    return () => {
      off();
      stop();
      store.dom.attach(null);
      store.dom.use(previous);
      store.dom.id = base;
    };
  }, [store, jali, scope]);
  useMount(() => {
    if (focused.current !== view.focused) keepPaneFocus(store.dom, view.focused);
    focused.current = view.focused;
  }, [store, view.focused]);
  const activate = (id: string) => {
    if (jali.get().view.focused === id) return;
    // The toolbar and editor already own DOM focus. A delayed pane focus would steal it.
    const held = store.focusHeld();
    store.holdFocus(true);
    try {
      jali.actions.focus(id);
    } finally {
      store.holdFocus(held);
    }
  };
  const domId = (id: string) => paneDomId(scope, id);
  return (
    <div className="jali-compact" dir={store.env.dir}>
      <span role="status">
        <span key={announcement.seq}>{announcement.text}</span>
      </span>
      <div role="toolbar" aria-label={label}>
        {list.map(({ id, title, focused }, i) => (
          <button
            key={id}
            type="button"
            aria-controls={domId(id)}
            aria-pressed={focused}
            tabIndex={focused ? 0 : -1}
            onClick={() => {
              flushSync(() => activate(id));
              store.dom.pane(id)?.focus();
            }}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const forward = (event.key === "ArrowRight") !== (dir === "rtl");
              const next = (i + (forward ? 1 : -1) + list.length) % list.length;
              activate(list[next]!.id);
              (event.currentTarget.parentElement!.children[next] as HTMLElement).focus();
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div ref={desk}>
        {list.map((p) => (
          <section
            key={p.id}
            id={domId(p.id)}
            hidden={!p.box}
            tabIndex={-1}
            aria-label={p.title}
            data-active={p.focused || undefined}
            onFocus={() => activate(p.id)}
            onPointerDown={() => activate(p.id)}
            style={
              p.box
                ? { left: p.box.x, top: p.box.y, width: p.box.width, height: p.box.height }
                : undefined
            }
          >
            {children(p)}
          </section>
        ))}
      </div>
    </div>
  );
}
