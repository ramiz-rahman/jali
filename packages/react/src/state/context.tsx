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
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";
import type { JaliStore } from "@jali/core/adapter";
import type { ReactEnv } from "../define";
import { reactDom } from "../dom/port";
import { paneHydration } from "./pane-hydration";
import { devMessage } from "@jali/core/adapter";

/** Subscription callback that never fires (inactive hooks and SSR-only snapshots). */
export const noopSubscribe = () => () => {};

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

export const StoreContext = /* @__PURE__ */ createContext<JaliStore | null>(null);

/** Each store's DOM id as the host gave it, and the provider that scopes it while mounted. */
const bases = new WeakMap<JaliStore, string>();
const owners = new WeakMap<JaliStore, string>();
/** The DOM ids of the mounted instances, to catch two with the same one. */
const mounted = /* @__PURE__ */ new Map<string, number>();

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
    try {
      if (process.env.NODE_ENV !== "production") {
        const n = mounted.get(id) ?? 0;
        if (n)
          console.error(
            devMessage(
              "J104",
              `two Jali roots on this page share the id "${id}", so their elements' ids repeat. Give each its own ` +
                "createJali({ id, label })",
            ),
          );
        mounted.set(id, n + 1);
      }
    } catch {
      /* no `process`: production */
    }
    return () => {
      owners.delete(store);
      try {
        if (process.env.NODE_ENV !== "production") {
          const left = (mounted.get(id) ?? 1) - 1;
          if (left) mounted.set(id, left);
          else mounted.delete(id);
        }
      } catch {
        /* no `process`: production */
      }
    };
  }, [store, uid]);
}

const isClient = () => true;
const isServer = () => false;

/** False on a server and while hydrating; true after, and on every render of a page rendered in the browser. Public:
 *  a part of the app that must not render on a server (or must render the same there) asks it. */
export const useHydrated = (): boolean => useSyncExternalStore(noopSubscribe, isClient, isServer);

export function StoreProvider({ store, children }: { store: JaliStore; children?: ReactNode }) {
  // The core finds React's elements through this port (dom/port.ts). Giving it is idempotent, so it is safe in render, and
  // it is in place before any effect or event of the instance runs. So is the DOM scope.
  store.dom.use(reactDom);
  useDomScope(store);
  // Hydrating a server's HTML (React reads the server's snapshot only then, and on a server): every part renders the
  // server's state, then what this device kept comes back once the panes have hydrated (workspace/element.ts; here
  // too, for a provider with no view). Idempotent, so safe in render; a page rendered in the browser never holds.
  const hydrating = !useHydrated();
  if (hydrating && typeof window !== "undefined") store.beginHydration();
  useEffect(() => paneHydration(store).whenSettled(() => store.endHydration()), [store]);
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
