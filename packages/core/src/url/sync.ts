/**
 * URL sync, through a location port (ports.ts): what `urlSync()` writes and reads (url/feature.ts). Deliberate
 * structural changes push a history entry; resizes replace it 120ms after the last move; view changes replace it.
 * Replaces are written at most once per 250 ms (browsers refuse more than about 100 history writes in 10 s), the
 * latest winning.
 */
import * as core from "../layout/engine";
import type { KindRegistry, Layout } from "../layout/types";
import type { HistoryMode } from "../state/commit/outcome";
import type { UrlState, UrlWriter } from "../state/types";
import { browserLocation, browserStorage, type LocationPort, type StoragePort } from "../ports";
import {
  BROKEN_KEY,
  PERSIST_MS,
  REPLACE_MS,
  fitsAddress,
  linkText,
  readSearch,
  searchWith,
  urlKeys,
  type Encoder,
  type UrlRead,
} from "./search";
import {
  joinPersonalSizes,
  splitPersonalSizes,
  structureKey,
  type LinkSizes,
  type PersonalSizes,
} from "./sizes";
import { devMessage } from "../dev-message";

declare const process: { env: { NODE_ENV?: string } };

export interface UrlSync extends UrlWriter {
  read(kinds: KindRegistry): UrlRead | null;
  /** Keep a copy of a link that could not be read. */
  keepBroken(code: string): void;
  onPop(fn: () => void): () => void;
  href(): string;
  /** A gesture holds the instance (`true`): a write waiting stays unwritten. Released (`false`): the write waiting is
   *  dropped, and the answer says whether there was one, so the instance writes its final state instead. */
  hold(on: boolean): boolean;
  /** How long this writer's own params would be in the address for `s`, as it writes them (its sizes setting
   *  included): the instance refuses an action past `MAX_LINK_TEXT` by it. */
  measure(s: UrlState): number;
  /** The instance's kinds, read when it writes: an address is written only once the reader would read it back whole
   *  with them (a param its kind can't read makes a layout link unreadable). `pages`: whether the instance has a
   *  curated page; without one, `page`, `item`, `tab` and `open` are left to the host. The instance calls this once. */
  readWith(kinds: () => KindRegistry, pages?: boolean): void;
}

export interface UrlSyncOptions {
  /** The address: the browser's history by default, or a router adapter (ports.ts). */
  location?: LocationPort;
  /** Where a link that could not be read is kept (and, in "local" mode, the sizes dragged), under keys that start
   *  with `prefix`. Default: localStorage under "jali". */
  storage?: StoragePort;
  /** Prefix for the instance's search params, when two instances share an address. */
  prefix?: string;
  /** What a layout link carries about sizes (LinkSizes). Default "local": the layout as designed. */
  sizes?: LinkSizes;
}

export function createUrlSync({
  location = browserLocation(),
  storage = browserStorage("jali"),
  prefix,
  sizes = "local",
}: UrlSyncOptions = {}): UrlSync {
  /** Told by the instance (`readWith`) whether it has a curated page: without one, the page's keys are the host's. */
  let keys = urlKeys(prefix);
  const sizesKey = `${prefix ?? ""}sizes`;
  /** The replace waiting for its slot: this instance's share of the address as it was asked for, merged into the
   *  address as it is when written, so what another instance wrote meanwhile stays. */
  let waiting: UrlState | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** When the last replace was written. */
  let replaced = -Infinity;
  // Cancelled for good (`jali.destroy()`): later writes are dropped, so none lands on the next route's address.
  let closed = false;
  // "local": the sizes the person dragged, per layout structure (a few layouts, most recent first).
  const loadSizes = (): [string, PersonalSizes][] => {
    try {
      const v: unknown = JSON.parse(storage.get(sizesKey) ?? "[]");
      if (!Array.isArray(v)) return [];
      return v.filter(
        (e): e is [string, PersonalSizes] =>
          Array.isArray(e) && typeof e[0] === "string" && !!e[1] && typeof e[1] === "object",
      );
    } catch {
      return [];
    }
  };
  const keepSizes = (layout: Layout, own: PersonalSizes) => {
    const key = structureKey(layout);
    const rest = loadSizes().filter(([k]) => k !== key);
    const next = Object.keys(own).length ? [[key, own] as [string, PersonalSizes], ...rest] : rest;
    storage.set(sizesKey, JSON.stringify(next.slice(0, 12)));
  };
  // One change is measured for the link budget, checked against the limits, read back and written: each layout is
  // split and encoded once, and the same layout (a layout is never changed in place) reuses what was made of it.
  const splits = new WeakMap<Layout, ReturnType<typeof splitPersonalSizes>>();
  const codes = new WeakMap<Layout, string>();
  const encode: Encoder = (layout) => {
    let code = codes.get(layout);
    if (code === undefined) codes.set(layout, (code = core.encode(layout)));
    return code;
  };
  /** What of `s` the address holds (in "local", without the sizes kept on the device), and those sizes. */
  const project = (s: UrlState): [UrlState, PersonalSizes | undefined] => {
    if (sizes !== "local" || s.page) return [s, undefined];
    let split = splits.get(s.layout);
    if (!split) splits.set(s.layout, (split = splitPersonalSizes(s.layout)));
    return [{ ...s, layout: split.layout }, split.sizes];
  };
  let warned = false;
  let kindsNow: (() => KindRegistry) | undefined;
  /** Whether the reader, with the instance's kinds, reads the address for `s` back whole: a layout link as a layout, a
   *  page link with every pane it opens. Without the kinds (a writer no instance told them), only the limits count. */
  const readsBack = (s: UrlState) => {
    if (!kindsNow) return true;
    const r = readSearch(searchWith("", s, keys, encode), kindsNow(), keys);
    if (!s.page) return !!r && "layout" in r;
    const opened = core.tree.panes(s.layout.root).filter((p) => !p.role).length;
    return !!r && "page" in r && r.page.opened.length === opened;
  };
  /** The same, keeping the sizes on the device; undefined (nothing written, nothing kept) when the address would be
   *  one no instance reads back whole. It never is from an action (they are refused first): only from a start-up
   *  layout the app gave (larger than a link, or with a param its kind can't read), which opens all the same, its
   *  address left as it was. */
  const linked = (s: UrlState): UrlState | undefined => {
    const [out, own] = project(s);
    if (!fitsAddress(out, keys, encode) || !readsBack(out)) {
      // Development only, behind the literal test a production build drops (dev.ts).
      try {
        if (process.env.NODE_ENV !== "production" && !warned)
          console.warn(
            devMessage(
              "J011",
              "the layout is one a link can't reopen; the address is left as it was",
            ),
          );
      } catch {
        /* no `process`: production */
      }
      warned = true;
      return undefined;
    }
    if (own) keepSizes(out.layout, own);
    return out;
  };
  /** The address with this instance's params from `s`, keeping everyone else's. */
  const search = (s: UrlState) => searchWith(location.search(), s, keys, encode);
  /** Write `next` unless the address says it already, and say whether it wrote. */
  const go = (next: string, mode: "push" | "replace") => {
    if (next === location.search()) return false;
    location.navigate(next, mode);
    return true;
  };
  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  /** Write the replace waiting, now. Only a write takes the slot: one that changes nothing (an action the address
   *  doesn't hold) leaves the next its turn at once, so a reload right after still reopens what is on screen (Chrome
   *  takes a reload's address before the page hears it is leaving). */
  const flush = () => {
    const s = waiting;
    drop();
    if (s && go(search(s), "replace")) replaced = Date.now();
  };
  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(flush, Math.max(0, ms));
  };
  /** Drop the replace waiting, and say whether there was one. */
  const drop = () => {
    stopTimer();
    const was = !!waiting;
    waiting = null;
    return was;
  };
  return {
    write(state: () => UrlState, mode: HistoryMode) {
      if (mode === "none" || closed) return;
      // A push is written at once, after the replace still waiting, so the entry it leaves says what it should.
      const s = linked(state());
      if (!s) return;
      if (mode === "push") {
        flush();
        go(search(s), "push");
        return;
      }
      // Each write is the state as it was asked for: a push after it can't slip its own state into the entry it
      // leaves. A debounced one (each move of a resize asks again) waits for the moves to rest, and for its slot.
      waiting = s;
      if (mode === "debounce")
        return schedule(Math.max(PERSIST_MS, replaced + REPLACE_MS - Date.now()));
      // A replace is written in its slot: a later one takes its place without moving the slot.
      const wait = replaced + REPLACE_MS - Date.now();
      if (wait <= 0) flush();
      else if (!timer) schedule(wait);
    },
    read(kinds) {
      const r = readSearch(location.search(), kinds, keys);
      if (sizes !== "local" || !r || !("layout" in r)) return r;
      const own = loadSizes().find(([k]) => k === structureKey(r.layout))?.[1];
      if (!own) return r;
      // The person's sizes are checked as the link was: a layout they would break opens as the link has it.
      const joined = joinPersonalSizes(r.layout, own);
      return core.validate(joined, kinds).ok ? { ...r, layout: joined } : r;
    },
    // The address as `write` puts it: sizes kept on the device ("local") are left out of it.
    measure: (s) => linkText(project(s)[0], keys, encode),
    readWith(kinds, pages = true) {
      kindsNow = kinds;
      keys = { ...urlKeys(prefix), pages };
    },
    cancel() {
      closed = true;
      drop();
    },
    drop: () => void drop(),
    // The page is leaving: a replace still waiting (up to 250 ms) is written now, so a reload reopens what was on screen.
    flush() {
      if (!closed) flush();
    },
    keepBroken: (code) => storage.set(`${prefix ?? ""}${BROKEN_KEY}`, code),
    // Back or Forward left the entry a waiting replace was for: it would write that entry's address over this one's.
    onPop: (fn) =>
      location.subscribe(() => {
        drop();
        fn();
      }),
    hold(on) {
      if (!on) return drop();
      stopTimer();
      return !!waiting;
    },
    // "Copy link" copies what is on screen: a replace still waiting is written first.
    href: () => (flush(), location.href()),
  };
}
