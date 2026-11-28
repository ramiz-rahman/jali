/**
 * The instance in React: one provider per store (it gives core the DOM port and scopes the DOM ids), one lifetime per
 * instance (`InstanceScope`), and `useStore`, which every part of Jali's reads it through.
 */
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useId,
  type ComponentType,
  type ReactNode,
} from "react";
import type { JaliStore } from "@jali/core/adapter";
import type { ReactEnv } from "../define";
import { reactDom } from "../dom/port";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

export const StoreContext = /* @__PURE__ */ createContext<JaliStore | null>(null);

/** Each store's DOM id as the host gave it, and the provider that scopes it while mounted. */
const bases = new WeakMap<JaliStore, string>();
const owners = new WeakMap<JaliStore, string>();
/** The DOM ids of the mounted instances, to catch two with the same one. */
const mounted = new Map<string, number>();

/**
 * The instance's DOM scope. An instance the host gave no `id` ("jali") scopes its ids with this mount's `useId()`, so
 * two on one page never share an id and their ARIA references never cross; the same on the server and in the
 * browser, and never stored. One the host gave an `id` keeps it; two mounted with the same one are a development
 * error. One provider per store scopes it (the first to render), so a second provider of the same store agrees.
 */
function useDomScope(store: JaliStore) {
  const uid = useId();
  if (!bases.has(store)) bases.set(store, store.dom.id);
  if (!owners.has(store)) owners.set(store, uid);
  const base = bases.get(store)!;
  if (owners.get(store) === uid)
    store.dom.id = base === "jali" ? `jali-${uid.replace(/[^\w-]/g, "")}` : base;
  useEffect(() => {
    // Claimed again after an unmount (StrictMode runs effects twice): the store is this provider's while mounted.
    if (!owners.has(store)) owners.set(store, uid);
    if (owners.get(store) !== uid) return;
    const id = store.dom.id;
    const n = mounted.get(id) ?? 0;
    try {
      if (process.env.NODE_ENV !== "production" && n)
        console.error(
          `Jali: two Jali roots on this page share the id "${id}", so their elements' ids repeat. Give each its own ` +
            "createJali({ id, label }).",
        );
    } catch {
      /* no `process`: production */
    }
    mounted.set(id, n + 1);
    return () => {
      owners.delete(store);
      const left = (mounted.get(id) ?? 1) - 1;
      if (left) mounted.set(id, left);
      else mounted.delete(id);
    };
  }, [store, uid]);
}

export function StoreProvider({ store, children }: { store: JaliStore; children?: ReactNode }) {
  // The core finds React's elements through this port (dom/port.ts). Giving it is idempotent, so it is safe in render, and
  // it is in place before any effect or event of the instance runs. So is the DOM scope.
  store.dom.use(reactDom);
  useDomScope(store);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/** A key per instance, for InstanceScope. */
const instanceKeys = new WeakMap<JaliStore, string>();
let instances = 0;

/**
 * One lifetime per instance for what Jali renders below it: given another instance (`<JaliRoot jali>` changed), its
 * parts mount again, so no ref, state or effect of theirs carries the old instance's history into the new one. Every
 * part of Jali's that a host can place (the view, the shelf, the page bar) and the dialog layer render inside one; the
 * host's own children around them stay mounted.
 */
export function InstanceScope({ children }: { children?: ReactNode }) {
  const store = useStore();
  let key = instanceKeys.get(store);
  if (!key) instanceKeys.set(store, (key = `jali-instance-${++instances}`));
  return <Fragment key={key}>{children}</Fragment>;
}

/** An instance as React code sees it: its kinds have components, its page a rail and header (define.ts). */
export type ReactJaliStore = Omit<JaliStore, "env"> & { env: ReactEnv };

export function useStore(): ReactJaliStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore() outside <StoreProvider>");
  return store as ReactJaliStore;
}

/** `Part` inside its own `InstanceScope`: a part of Jali's that a host places itself (the shelf, the page bar). */
export const scoped = <P extends object>(Part: ComponentType<P>) =>
  function Scoped(props: P) {
    return (
      <InstanceScope>
        <Part {...props} />
      </InstanceScope>
    );
  };
