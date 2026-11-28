/**
 * What an app says about a kind of pane (`PaneOptions`: its title, sizes, identity, follow), and what a pane reports
 * (its commands, its activity). A framework adapter adds the view: @jali/react's `definePane` adds `Component` and
 * `icon`.
 */
import type { NodeId, ObjectRef } from "../layout/types";

import type { Identity, IsAny, Params, ParamsDeclaration, ParamValue } from "./params";

// ---------- commands and activity ----------

/**
 * A command a pane adds to ⌘K while it is focused ("Run query", "Save"). `keys` is the label only: the content
 * handles its own keys. `disabled` greys it out, with the reason read to screen readers.
 */
export interface PaneCommand {
  id: string;
  title: string;
  run: () => void;
  keys?: string | undefined;
  disabled?: string | false | undefined;
}

/**
 * What a pane reports about itself; shown in its header, its tab, the shelf and the status line. `"working"` is busy
 * work the person waits for; `"live"` is ongoing, healthy work that is meant to go on (recording, streaming, playback).
 */
export type PaneActivity = "idle" | "loading" | "working" | "live" | "needs-you" | "error";

/** Activities, most pressing first; `"idle"` is none of them. Live work is healthy and meant to go on, so it is the
 *  least pressing: a pane that is working or waiting for the person says so first. */
export const ACTIVITY_URGENCY: readonly PaneActivity[] = [
  "error",
  "needs-you",
  "working",
  "loading",
  "live",
];

/** The most pressing of several activities (a folded strip's tabs, a pane's several reporters), or undefined. */
export const mostPressing = (
  all: readonly (PaneActivity | undefined)[],
): PaneActivity | undefined => ACTIVITY_URGENCY.find((a) => all.includes(a));

/** `data-*` attributes a pane sets from its data (usePaneAttributes), such as `{ "data-connection": "production" }`. */
export type PaneAttributes = Record<`data-${string}`, string>;

/** Which pane failed (`createJali({ onPaneError })`): its id, null in the peek sheet, and what it was showing. */
export interface PaneErrorInfo {
  pane: NodeId | null;
  ref: ObjectRef;
}

// ---------- a kind ----------

/** Widths in px. A pane folds into a tab rather than go below its minimum. */
export interface PaneWidth {
  /** The narrowest the content still works at. Default 240. */
  min?: number;
  /** Where spare space takes the pane first, before any sibling grows past its own. Default: `min`. */
  comfortable?: number;
  /** The widest the content usefully uses: spare space past it goes to the neighbours first. Default: none. */
  max?: number;
}

/** Heights in px, with the same rules as widths, down a column. A pane folds into a tab rather than go below its
 *  minimum. */
export interface PaneHeight {
  /** The shortest the content still works at. Default 160. */
  min?: number;
  /** Where spare height takes the pane first, before any pane above or below grows past its own. Default: `min`. */
  comfortable?: number;
  /** The tallest the content usefully uses: spare height past it goes to the neighbours first. Default: none. */
  max?: number;
}

export const DEFAULT_MIN_WIDTH = 240;
export const DEFAULT_MIN_HEIGHT = 160;

/** What an app says about a kind of pane, apart from how it renders. `P` is the type of its params. */
export interface PaneOptions<P = Params> {
  /** How to read each param back from a link: `{ id: Number, tab: optional(String) }`, or a Standard Schema of the
   *  whole object (`v.object({ id: v.number() })`). A ref missing a required param, or holding a value its type
   *  can't read, does not open: see the Pane kinds guide. Without `params`, params are plain values. */
  params?: ParamsDeclaration;
  /** The pane's title in its header, its tab and ⌘K. */
  title: string | ((params: P) => string);
  width?: PaneWidth;
  height?: PaneHeight;
  /** The type of object shown, when several kinds show the same objects differently. Two panes show the same
   *  object when this and their identities match. Default: the kind. */
  shows?: string;
  /** What makes two panes of this kind the same object: a value compared as JSON (text, a number, a flag, or a list or
   *  record of those). Default: every param, compared as text (`1` equals `"1"`). One it can't give (it throws, or
   *  gives something JSON can't write) falls back to the default. `undefined`: this ref matches no other pane. */
  identity?: (params: P) => Identity | undefined;
  /** Every pane is new (a scratch note): never matched against an open pane, never listed in Recent. */
  scratch?: boolean;
  /** Listed in Recent. Default true (false for scratch kinds). */
  inRecent?: boolean | ((params: P) => boolean);
  /** Keep the content as it is while a divider is dragged, and reflow once on release: for long lists and charts. */
  holdWhileResizing?: boolean;
  /**
   * What a following pane of this kind shows when its list selects an object of another kind: the params for it, or
   * `undefined` to keep what it shows. A chart that follows a watchlist of quotes:
   * `follow: (selected) => ({ symbol: selected.params.symbol })`. A follower of the selected object's own kind always
   * shows that object. Params left `undefined` are left out, and params its kind can't read keep the pane as it is.
   */
  follow?: (selected: ObjectRef) => FollowParams<P> | undefined;
  /**
   * For a list: the kind of the objects it selects (`"quote"` for a watchlist that calls `select(quote(...))`). A pane
   * of this kind with no selection yet starts on what its follower of that kind shows, when the layout gives it one:
   * at start-up, on a link, after a preset or `setLayout`. Read the selection back to put the cursor there.
   */
  selects?: string;
  /** What may happen to panes of this kind: `{ fullScreen: false }` for content that can't fill a screen. A kind can
   *  only turn controls off; the instance's `allow` decides the rest. */
  allow?: import("../actions/allow").PaneAllow;
  /** The buttons in this kind's header, replacing the instance's: a list, or a function that adjusts it
   *  (`(defaults) => defaults.filter((b) => b !== "tuck")`). Leave it out for Jali's. Everything allowed is in the pane's menu. */
  buttons?: import("../present/buttons").PaneButtons;
  /** Phones only. `stack: false` keeps this kind out of stacked view; `place` asks for its half of it. */
  phone?: { stack?: boolean; place?: "top" | "bottom" };
}

/** What a kind's `follow` gives: its params, each one possibly missing (Jali checks them against `params`). */
export type FollowParams<P> = { [K in keyof P]?: ParamValue | undefined };

/** A kind as the instance keeps it. `transient` is set by the instance on its launcher. */
export interface PaneKindBase extends PaneOptions<never> {
  kind: string;
  transient?: boolean;
}

/**
 * An object of the kind `K`, with its params typed: what a kind's call returns (`note({ id: 2 })` is a
 * `Ref<"note", { id: number }>`). It is an `ObjectRef` too, the wide type links and agents use, which can name
 * anything; `kind` tells one kind's refs from another's, so a check of it narrows the params.
 */
export interface Ref<K extends string = string, P = Params> {
  readonly kind: K;
  readonly params: P;
}

/** The refs of an instance's kinds: each defined kind's `Ref`, and `ObjectRef` for a kind without a call. */
export type RefOf<D> = D extends { (...args: never[]): infer R extends ObjectRef } ? R : ObjectRef;

/** What a kind's call takes: its params, where an optional one may be given as `undefined` (it is left out). */
type GivenParams<P> =
  IsAny<P> extends true ? P : { [K in keyof P]: {} extends Pick<P, K> ? P[K] | undefined : P[K] };

/** A defined kind. Call it to name an object of the kind: `note({ id: 2 })` is `{ kind: "note", params: { id: 2 } }`. */
export type PaneDefinition<
  P = Params,
  D extends PaneKindBase = PaneKindBase,
  K extends string = string,
> = D & {
  (...params: {} extends P ? [params?: GivenParams<P>] : [params: GivenParams<P>]): Ref<K, P>;
  readonly kind: K;
};

/** Gives a kind the call that builds its refs. Framework adapters build `definePane` on this. */
export function defineKind<P, D extends PaneKindBase, K extends string = string>(
  def: D & { kind: K },
): PaneDefinition<P, D, K> {
  // An optional param given as `undefined` is left out, as a link would leave it. The ref is plain data: what a link
  // may carry of it is the kind's to say (`linkRef`), so a copy is the same ref.
  const ref = (params: Record<string, ParamValue | undefined> = {}): ObjectRef => ({
    kind: def.kind,
    params: Object.fromEntries(
      Object.entries(params).filter((e): e is [string, ParamValue] => e[1] !== undefined),
    ),
  });
  return Object.assign(ref, def) as unknown as PaneDefinition<P, D, K>;
}
