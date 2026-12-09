/**
 * The address's own params: a layout link (`?l=`, layout/codec) or a page link (`?page=`), with the zoom, the rows'
 * scroll and the preset the layout came from. The peek never rides along: a reload closes it. Pure: what an instance
 * writes (`buildSearch`) and what it reads back (`readSearch`).
 */
import * as core from "../layout/engine";
import type { KindRegistry, Layout, NodeId, ObjectRef, ViewState } from "../layout/types";
import type { ItemId } from "../page/definition";
import type { UrlState } from "../state/types";
import { readLayout, readRef } from "../url/link-params";
import { sameRef } from "../layout/ops/ref";
import { zoomable } from "../layout/fit/overlay";
import { fitsLink, linkUsage, MAX_LINK_TEXT, OPEN_MAX } from "../layout/codec/limits";

export const PERSIST_MS = 120;
/** The least time between two replaces: more in between wait, and only the latest is written. */
export const REPLACE_MS = 250;
export const BROKEN_KEY = "broken-layout";

/** The characters the ref text gives a meaning to, written `%XX` inside a kind, a key or a text value. */
const escape = (text: string) =>
  text.replace(/[%~=#!]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const unescape = (text: string) =>
  text.replace(/%(25|7E|3D|23|21)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/**
 * A ref as text, for a page's `open=`: `record~table=orders~id=#42~draft=!true`. A number is marked `#`
 * and a flag `!`, so both come back as they went. In a kind, a key or a text value, `%`, `~`, `=`, `#` and `!` are
 * written `%25`, `%7E`, `%3D`, `%23` and `%21`, so any text comes back as it went (`"#123"` stays text). Text
 * without them is written as it is, so links from before read the same.
 */
export function encodeRef(ref: ObjectRef): string {
  const params = Object.entries(ref.params).map(
    ([k, v]) =>
      `${escape(k)}=${typeof v === "number" ? `#${v}` : typeof v === "boolean" ? `!${v}` : escape(v)}`,
  );
  return [escape(ref.kind), ...params].join("~");
}
export function decodeRef(text: string): ObjectRef | null {
  const [kind, ...rest] = text.split("~");
  if (!kind) return null;
  const params: [string, ObjectRef["params"][string]][] = [];
  for (const p of rest) {
    const i = p.indexOf("=");
    if (i < 1) return null;
    const v = p.slice(i + 1);
    // A number is finite, and written: `#Infinity` or `# ` (which Number() reads as 0) stays the text it is.
    const n = v.startsWith("#") ? v.slice(1) : "";
    params.push([
      unescape(p.slice(0, i)),
      n.trim() !== "" && Number.isFinite(Number(n))
        ? Number(n)
        : v === "!true" || v === "!false"
          ? v === "!true"
          : unescape(v),
    ]);
  }
  // Own keys only: a key such as `__proto__` is a param like any other.
  return { kind: unescape(kind), params: Object.fromEntries(params) };
}

/** A ref from a link that its kind can read; an unknown kind is kept (the pane says so), unreadable params are not. */
const readable = (kinds: KindRegistry, ref: ObjectRef) =>
  !Object.hasOwn(kinds, ref.kind) || !kinds[ref.kind]!.checkParams?.(ref.params);

/**
 * The search params an instance owns. Every other param in the address is the host's and is kept as it is. `prefix`
 * names them apart when two instances share one address (`{ prefix: "w2." }` writes `w2.l`, `w2.zoom`, ...).
 */
export interface UrlKeys {
  /** `false`: the instance has no curated page, so `page`, `item`, `tab` and `open` are the host's (its pagination,
   *  its selected tab), neither read nor removed. */
  pages?: boolean;
  layout: string;
  zoom: string;
  /** Only removed: an older link's peek is ignored, and gone from the address at the next write. */
  peek: string;
  page: string;
  item: string;
  tab: string;
  open: string;
  preset: string;
  scroll: string;
}
export function urlKeys(prefix = ""): UrlKeys {
  return {
    layout: `${prefix}l`,
    zoom: `${prefix}zoom`,
    peek: `${prefix}peek`,
    page: `${prefix}page`,
    item: `${prefix}item`,
    tab: `${prefix}tab`,
    open: `${prefix}open`,
    preset: `${prefix}preset`,
    scroll: `${prefix}scroll`,
  };
}

/**
 * The old lab's page params (`?app=review`, `arr`, from before pages had ids, 19 Nov 2026) are read and cleared only by
 * the instance without a prefix: links from then never had one, and beside a prefixed instance `app` and `arr` are
 * the host's.
 */
const legacyKeys = (k: UrlKeys) => k.layout === "l";

/** The keys of a curated page's link, when the instance has one (`UrlKeys.pages`). */
const pageKeys = (k: UrlKeys) => (k.pages === false ? [] : [k.page, k.item, k.tab, k.open]);

/** Whether `q` holds an old lab link's page params (`?app=review`), which only an instance with a page reads. */
const oldLabLink = (q: URLSearchParams, k: UrlKeys) =>
  k.pages !== false && legacyKeys(k) && q.get("app") === "review";

/**
 * A curated page's link carries content only: the item, the view in use and the panes opened while investigating.
 * The mode and the split layout are the reader's own, so the same link opens in each person's way of working.
 */
function pageParams(q: URLSearchParams, s: UrlState, k: UrlKeys) {
  q.delete(k.layout);
  for (const key of [...pageKeys(k), k.preset]) q.delete(key);
  // Only an old lab link's own params go (`app=review` and its `arr`): any other `app` or `arr` is the host's.
  if (oldLabLink(q, k)) for (const key of ["app", "arr"]) q.delete(key);
  if (!s.page) return;
  const focused = core.tree.panes(s.layout.root).find((p) => p.id === s.view.focused)?.role;
  setPage(q, k, {
    page: s.page.profile,
    item: s.page.item,
    tab: s.page.mode === "single" ? s.page.tab : (focused ?? s.page.tab),
    open: core.tree.panes(s.layout.root).flatMap((p) => (p.role ? [] : [p.ref])),
  });
}

/**
 * The maximised pane as a link names it. A page's opened panes get new ids when a link is read, so one of them is named
 * by its place among the link's opened panes (`~2`, the second); a view, and any pane of a layout, by its id, a view's
 * starting with `~` escaped with another (`~~1` is the view `~1`), so every value reads back to its own pane.
 */
function zoomText(s: UrlState, id: NodeId): string {
  const at = s.page
    ? core.tree
        .panes(s.layout.root)
        .filter((p) => !p.role)
        .findIndex((p) => p.id === id)
    : -1;
  return at >= 0 ? `~${at + 1}` : s.page && id.startsWith("~") ? `~${id}` : id;
}

/** A page link's params, in the order an instance writes them. */
function setPage(q: URLSearchParams, k: UrlKeys, link: PageLink) {
  q.set(k.page, link.page);
  if (link.item !== undefined) q.set(k.item, String(link.item));
  if (link.tab !== undefined) q.set(k.tab, link.tab);
  for (const ref of link.open ?? []) q.append(k.open, encodeRef(ref));
}

/** A link to a curated page: which page, its item, the view in use and the panes opened from it. */
interface PageLink {
  /** The page's id (its `id`). */
  page: string;
  /** The item it shows. Default: the one the reader saw last, else the page's first. */
  item?: ItemId;
  /** The view in use (its id). Default: the one the reader used last, else the page's home view. */
  tab?: string;
  /** Panes opened from the page's views, in order. A link with any opens in Split view. */
  open?: readonly ObjectRef[];
}
/** The search string for `s`, keeping every param of `search` that is not the instance's. */
export function buildSearch(search: string, s: UrlState, k: UrlKeys = urlKeys()): string {
  return searchWith(search, s, k, core.encode);
}

/** The layout's code as an address writes it: `core.encode`, or a writer's own that remembers the codes it made. */
export type Encoder = (layout: Layout) => string;

/** `buildSearch`, with the layout's code from `encode`. */
export function searchWith(search: string, s: UrlState, k: UrlKeys, encode: Encoder): string {
  const q = new URLSearchParams(search);
  // The instance's params all go, then come back after the host's in one order, so the same state always writes the
  // same address: a write that changes nothing makes no history entry. A peek is never in the address; an older
  // link's goes at the first write.
  for (const key of [k.zoom, k.scroll, k.peek]) q.delete(key);
  pageParams(q, s, k);
  if (!s.page) q.set(k.layout, encode(s.layout));
  // The preset the layout came from, so a link marks the right one and Reset rebuilds it. Only beside a layout.
  if (!s.page && s.presetId) q.set(k.preset, s.presetId);
  // Docks are personal and never written into the address (rule 12 / #122): only a layout pane's zoom goes in.
  if (s.view.zoomed && core.tree.find(s.layout.root, s.view.zoomed))
    q.set(k.zoom, zoomText(s, s.view.zoomed));
  if (!s.page) setScroll(q, k, s.view);
  const text = q.toString();
  return text ? `?${text}` : "";
}

/** Rows that scroll sideways, where each came to rest: `week:732`, comma-separated. None at their start. */
function setScroll(q: URLSearchParams, k: UrlKeys, view: ViewState) {
  const scroll = Object.entries(view.scroll ?? {}).filter(([, v]) => Math.round(v) > 0);
  if (scroll.length) q.set(k.scroll, scroll.map(([id, v]) => `${id}:${Math.round(v)}`).join(","));
}

/** How long the instance's own params are for `s`, as `buildSearch` writes them (its encoder: the layout's code, the
 *  page's params, zoom, scroll and the preset), the host's left out: what `MAX_LINK_TEXT` limits. */
export const linkText = (
  s: UrlState,
  k: UrlKeys = urlKeys(),
  encode: Encoder = core.encode,
): number => ownText(new URLSearchParams(searchWith("", s, k, encode)), k);

/** Whether an address for `s` could be read back whole: within every limit a link has (layout/codec/limits.ts). */
export const fitsAddress = (
  s: UrlState,
  k: UrlKeys = urlKeys(),
  encode: Encoder = core.encode,
): boolean => fitsLink(linkUsage(s.layout, !!s.page)) && linkText(s, k, encode) <= MAX_LINK_TEXT;

/** A page link: its view, its item as the link wrote it (text; the page converts it to its own type), and the
 *  panes opened from links. `item` is undefined when the link names none. */
export interface PageRead {
  /** The page the link names (its `id`); undefined for an old lab link (`?app=review`). */
  page?: string;
  tab: string;
  item: string | undefined;
  opened: ObjectRef[];
  /** The opened pane the link maximised, by its place among `opened` (from 1). */
  zoomOpened?: number;
}
/** What the address holds: a layout and view, a code that could not be read (`broken`), a page link, or a preset
 *  alone (`?preset=compare`, a link written by hand: it opens that preset). `preset` beside a layout: the preset a
 *  layout link says it came from, when it names one. */
export type UrlRead =
  | { layout: Layout; view: Partial<ViewState>; preset?: string }
  | { broken: string; view: Partial<ViewState>; preset?: string }
  | { page: PageRead; view: Partial<ViewState> }
  | { openPreset: string; view: Partial<ViewState> };

/** The instance's own params in `q` (never the host's, nor an older link's peek), as the address has them: what a link's
 *  text limit measures, the same way for the writer and the reader. */
function ownText(q: URLSearchParams, k: UrlKeys): number {
  const own = new Set([k.layout, k.zoom, ...pageKeys(k), k.preset, k.scroll]);
  const out = new URLSearchParams();
  for (const [key, value] of q) if (own.has(key)) out.append(key, value);
  return out.toString().length;
}

export function readSearch(
  search: string,
  kinds: KindRegistry,
  k: UrlKeys = urlKeys(),
): UrlRead | null {
  const q = new URLSearchParams(search);
  // Longer than any address an instance writes: none of it is read (a layout link opens the fallback, a page link
  // opens the page without the panes it names).
  const tooLong = ownText(q, k) > MAX_LINK_TEXT;
  // `?app=review` is the old combined lab app's form from before pages had ids (19 Nov 2026).
  if ((k.pages !== false && q.get(k.page)) || oldLabLink(q, k))
    return readPage(q, kinds, k, tooLong);
  return readLayoutLink(q, kinds, k, tooLong);
}

/** A page link. An older link's `peek=` is ignored: a peek is never in the address. */
function readPage(q: URLSearchParams, kinds: KindRegistry, k: UrlKeys, tooLong: boolean): UrlRead {
  const zoom = q.get(k.zoom);
  const { opened, zoomOpened } = readOpened(q.getAll(k.open), kinds, zoom, tooLong);
  const page = q.get(k.page) || undefined;
  const view: Partial<ViewState> = pageZoom(zoom);
  return {
    page: {
      ...(page ? { page } : {}),
      tab: q.get(k.tab) ?? "",
      item: q.get(k.item) || undefined,
      opened,
      ...(zoomOpened ? { zoomOpened } : {}),
    },
    view,
  };
}

/** A page link's maximised pane, by its id: checked once the page's layout is built (`page.open`), as only a pane it
 *  shows can be maximised. `~N` names an opened pane (readOpened); `~~` starts an id that starts with `~`. */
function pageZoom(zoom: string | null): Partial<ViewState> {
  if (!zoom || (zoom.startsWith("~") && !zoom.startsWith("~~"))) return {};
  return { zoomed: zoom.startsWith("~~") ? zoom.slice(1) : zoom };
}

/**
 * The panes a page link opened: each object once, in the link's order, and at most OPEN_MAX (every one is a full open
 * and fit). The zoom's opened pane (`~N`, zoomText) is followed through what the read leaves out, to its place among
 * those read (`zoomOpened`, from 1; 0 for none).
 */
function readOpened(texts: string[], kinds: KindRegistry, zoom: string | null, tooLong: boolean) {
  const opened: ObjectRef[] = [];
  let place = (zoom?.startsWith("~") && Number(zoom.slice(1))) || 0,
    zoomOpened = 0;
  for (const text of tooLong ? [] : texts) {
    place--;
    // A hand-made link may name more than an instance writes: the first OPEN_MAX are read.
    if (opened.length >= OPEN_MAX) break;
    const r = readOpen(kinds, text, opened);
    if (!r) continue;
    opened.push(r);
    if (!place) zoomOpened = opened.length;
  }
  return { opened, zoomOpened };
}

/** One `open=` of a page link, unless it can't be read or names an object read already. */
function readOpen(kinds: KindRegistry, text: string, read: ObjectRef[]): ObjectRef | undefined {
  const ref = decodeRef(text);
  if (!ref || !Object.hasOwn(kinds, ref.kind) || !readable(kinds, ref)) return undefined;
  // A link never sets a param only the app sets (`appOnly`): every ref read from it is without them.
  const r = readRef(kinds, ref);
  // Each object once (`sameRef`: the same kind and params, in any key order); a scratch kind's panes are each
  // their own, so each opened one comes back.
  if (!kinds[r.kind]!.scratch && read.some((x) => sameRef(x, r))) return undefined;
  return r;
}

/** A layout link, a code that could not be read, or a preset alone. */
function readLayoutLink(
  q: URLSearchParams,
  kinds: KindRegistry,
  k: UrlKeys,
  tooLong: boolean,
): UrlRead | null {
  const code = q.get(k.layout);
  const preset = q.get(k.preset) || undefined;
  if (!code) return preset && !tooLong ? { openPreset: preset, view: {} } : null;
  const named = preset ? { preset } : {};
  const decoded = tooLong ? null : core.decode(code, kinds);
  if (!decoded) return { broken: code, view: {}, ...named };
  const layout = readLayout(kinds, decoded);
  return { layout, view: layoutView(q, k, layout), ...named };
}

/** A layout link's view: its maximised pane and its scrolled rows. */
function layoutView(q: URLSearchParams, k: UrlKeys, layout: Layout): Partial<ViewState> {
  const view: Partial<ViewState> = {};
  const zoom = q.get(k.zoom);
  // Only a pane on screen can be maximised: one the layout hides is left unzoomed.
  if (zoomable(layout, zoom)) view.zoomed = zoom;
  const scroll = readScroll(q.get(k.scroll), layout);
  if (scroll) view.scroll = scroll;
  return view;
}

/** `week:732,board:40`: offsets for rows of `layout` that scroll sideways. Anything else in it is left out. */
function readScroll(text: string | null, layout: Layout): Record<NodeId, number> | undefined {
  if (!text) return undefined;
  const out = new Map<NodeId, number>();
  for (const part of text.split(",")) {
    const at = part.lastIndexOf(":");
    const id = at > 0 ? scrollRow(layout, part.slice(0, at)) : undefined;
    const value = Number(part.slice(at + 1));
    if (id && Number.isFinite(value) && value >= 0) out.set(id, Math.round(value));
  }
  return out.size ? Object.fromEntries(out) : undefined;
}

/** The canonical id of a sideways-scrolling row in `layout`, if `id` names one. */
const scrollRow = (layout: Layout, id: NodeId): NodeId | undefined => {
  const node = core.tree.find(layout.root, id);
  return node?.type === "row" && node.scroll === "x" ? node.id : undefined;
};
