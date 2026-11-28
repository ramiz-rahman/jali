/**
 * A pane that shows one session: the transcript, the timeline, the mixer, the markers and the segment detail. Each is
 * made the same way and differs only in its body, so the kind is made here once:
 *
 *  - its params are `{ session }` and any of its own (the detail's `segment`); its title is its name and the
 *    session's title ("Mixer · The Eagle has landed"), unless it gives its own;
 *  - it follows the library (the library selects a session's transcript, and each follower shows that session), or,
 *    for a kind with params of its own, the list it is opened from;
 *  - its body gets the session with the person's edits (`view`), the transport as this session sees it, the object
 *    `resolve` finds in it (`item`), and the "not loaded" note for a session the transport isn't playing, to place
 *    where the body shows it (`notLoaded`, null when there is nothing to say). It is never rendered for a session the
 *    library doesn't have, or an object the session doesn't: the pane says "no signal" instead.
 */
import type { ComponentType, ReactNode } from "react";
import type { ObjectRef } from "jali-layout";
import {
  definePane,
  useTitle,
  type MissingProps,
  type PaneOptionsReact,
  type PaneProps,
} from "jali-layout/react";
import { useSessionTransport, type SessionTransport } from "../../audio/react";
import { useSessionView } from "../../model/react";
import type { SessionView } from "../../model/view";
import { findCatalogue, type Catalogue } from "../../sessions/catalog";
import { sessionOf } from "./refs";
import { Missing, NotInTransport } from "./states";

const sessionParams = { session: String };

/** A kind's params beyond `session`: names, as links carry them. */
type Extra = Record<string, StringConstructor>;
type Declared<E extends Extra> = typeof sessionParams & E;
type ParamsOf<E extends Extra> = { session: string } & { [K in keyof E]: string };

export type SessionPaneProps<E extends Extra = {}, Item = undefined> = PaneProps<ParamsOf<E>> & {
  view: SessionView;
  transport: SessionTransport;
  /** What `resolve` found for these params. */
  item: Item;
  /** The "not loaded" note, or null: the body puts it where it reads. */
  notLoaded: ReactNode;
};

type SessionPaneOptions<E extends Extra, Item> = Omit<
  PaneOptionsReact<ParamsOf<E>>,
  "params" | "title" | "follow" | "Component" | "Missing"
> & {
  /** Params beyond `session`. */
  params?: E;
  /** The pane's name, before the session's title: "Mixer", or one from the session's words ("Lyrics" for a song). */
  name?: string | ((catalogue: Catalogue | undefined) => string);
  /** The whole title, for a kind whose name isn't followed by the session's title. */
  title?: (params: ParamsOf<E>) => string;
  /** The object the params name in the session; `undefined` shows "no signal". */
  resolve?: (view: SessionView, params: ParamsOf<E>) => Item | undefined;
  /** What "This … is gone" names: the session, or the kind's own object. */
  missing?: "session" | "segment";
  /**
   * Whether the body is given the "not loaded" note for a session the transport isn't playing. Never in a peek: a peek
   * is a quick look at the content, and the session is loaded from the pane itself.
   */
  notLoaded: boolean;
  Body: ComponentType<SessionPaneProps<E, Item>>;
};

/** A follower's `follow`: the selected object's session, if it names one. */
const followSession = (selected: ObjectRef) => {
  const session = sessionOf(selected);
  return session ? { session } : undefined;
};

export function defineSessionPane<
  const K extends string,
  const E extends Extra = {},
  Item = undefined,
>(
  kind: K,
  {
    params,
    name,
    title,
    resolve,
    missing = "session",
    notLoaded,
    Body,
    ...options
  }: SessionPaneOptions<E, Item>,
) {
  const Gone = ({ openHere }: Pick<MissingProps, "openHere">) => (
    <Missing what={missing} openHere={openHere} />
  );
  /** What the params name in the session, boxed: none is "no signal". A kind without `resolve` names the session. */
  const find = (view: SessionView, p: ParamsOf<E>): { item: Item } | undefined => {
    if (!resolve) return { item: undefined as Item };
    const item = resolve(view, p);
    return item === undefined ? undefined : { item };
  };
  const saysNotLoaded = (inTransport: boolean, inPeek: boolean) =>
    notLoaded && !inTransport && !inPeek;

  function SessionPane(props: PaneProps<ParamsOf<E>>) {
    const p = props.params as ParamsOf<E>;
    // A tab squeezed beside others says the pane's name ("Mixer") rather than cutting the session's title off.
    useTitle(title ? null : titleOf(p), { short: shortOf(p) });
    const view = useSessionView(p.session);
    const transport = useSessionTransport(p.session);
    const found = view && find(view, p);
    if (!view || !found) return <Gone openHere={props.openHere} />;
    const note = saysNotLoaded(transport.inTransport, props.inPeek) ? (
      <NotInTransport session={view.session.id} />
    ) : null;
    return <Body {...props} view={view} transport={transport} item={found.item} notLoaded={note} />;
  }
  SessionPane.displayName = `SessionPane(${kind})`;
  const shortOf = ({ session }: ParamsOf<E>) => {
    const c = findCatalogue(session);
    return typeof name === "function" ? name(c) : (name ?? kind);
  };
  const titleOf =
    title ??
    ((p: ParamsOf<E>) => `${shortOf(p)} · ${findCatalogue(p.session)?.title ?? p.session}`);
  const kindOptions: PaneOptionsReact<ParamsOf<E>> = {
    ...options,
    title: titleOf,
    // A kind with params of its own follows the list it was opened from as Jali does; a session pane follows the
    // library's session.
    ...(params ? {} : { follow: followSession }),
    Component: SessionPane,
    Missing: Gone,
  };
  // Jali types a kind by its declared params, which a generic template can't spell out to it: the options are
  // checked above, and the kind is typed by its declaration.
  const declared = { ...sessionParams, ...params } as Declared<E>;
  return definePane<K, Declared<E>>(kind, {
    ...kindOptions,
    params: declared,
  } as unknown as Parameters<typeof definePane<K, Declared<E>>>[1]);
}
