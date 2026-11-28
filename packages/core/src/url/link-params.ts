/**
 * Which params a link carries: none an app sets alone (`appOnly`), none it keeps out (`link: false`); and, read back,
 * the app's own put back where a pane still shows the same object.
 */
import type { KindRegistry, Layout, ObjectRef, PaneKind } from "../layout/types";
import { map } from "../layout/tree/tree";

import { asText, without } from "../kinds/params";

/** `ref` without the params `drop` names for its kind; the same ref when it has none. */
function dropParams(
  kinds: KindRegistry,
  ref: ObjectRef,
  drop: (k: PaneKind) => readonly string[] | undefined,
): ObjectRef {
  const kind = Object.hasOwn(kinds, ref.kind) ? kinds[ref.kind]! : undefined;
  const names = kind ? drop(kind) : undefined;
  const params = without(ref.params, names);
  return params === ref.params ? ref : { ...ref, params };
}

/** Every pane's ref in `layout` through `fn`; the same layout when none changes. */
function mapRefs(layout: Layout, fn: (ref: ObjectRef, id: string) => ObjectRef): Layout {
  const root = map(layout.root, (n) => {
    if (n.type !== "pane") return n;
    const ref = fn(n.ref, n.id);
    return ref === n.ref ? n : { ...n, ref };
  });
  return root === layout.root ? layout : { ...layout, root };
}

const written = (k: PaneKind) => (k.unlinked ? [...(k.appOnly ?? []), ...k.unlinked] : k.appOnly);

/** `ref` as a link carries it: without its kind's app-only and `link: false` params. The same ref when it has none. */
export function linkRef(kinds: KindRegistry, ref: ObjectRef): ObjectRef {
  return dropParams(kinds, ref, written);
}

/** `layout` as a link carries it: every pane's ref as `linkRef` gives it. The same layout when none has any. */
export function linkLayout(kinds: KindRegistry, layout: Layout): Layout {
  return mapRefs(layout, (ref) => linkRef(kinds, ref));
}

/** `ref` as read from a link: without app-only params, which a link never sets. A `link: false` param it carries is
 *  kept. A link is read only with refs of kinds the workspace has: a layout link naming another is refused whole
 *  (`validate`), and a page link's opened pane of one is skipped, so no ref needs reading again when a kind arrives. */
export function readRef(kinds: KindRegistry, ref: ObjectRef): ObjectRef {
  return dropParams(kinds, ref, (k) => k.appOnly);
}

/** `layout` as read from a link: every pane's ref as `readRef` gives it. */
export function readLayout(kinds: KindRegistry, layout: Layout): Layout {
  return mapRefs(layout, (ref) => readRef(kinds, ref));
}

/**
 * `layout` from the address, with the params the address doesn't hold (`appOnly` and `link: false`) put back from the
 * app's own layouts: a pane that has none of them takes them from the first of `from` with a pane of the same id and
 * kind showing the same object apart from them. `from` is the layout on screen (so Back and Forward keep them on a
 * pane that is still open), then the preset the link names (so a reload keeps what the preset gave its panes). Only
 * the app's layouts are read, and only an exact match takes anything, so a link still can't set an app-only param.
 */
export function keepOwnParams(
  kinds: KindRegistry,
  layout: Layout,
  from: readonly (Layout | undefined)[],
): Layout {
  const owners = from.map((l) => {
    const refs = new Map<string, ObjectRef>();
    if (l)
      map(l.root, (n) => {
        if (n.type === "pane") refs.set(n.id, n.ref);
        return n;
      });
    return refs;
  });
  return mapRefs(layout, (ref, id) =>
    keepOwnRef(
      kinds,
      ref,
      owners.map((refs) => refs.get(id)),
    ),
  );
}

/**
 * `ref` from the address, with the params the address doesn't hold (`appOnly` and `link: false`) put back from the
 * first of `owners` (the app's own refs) of the same kind showing the same object apart from them; else `ref`. A ref
 * that holds any of those params already is left as it is.
 */
export function keepOwnRef(
  kinds: KindRegistry,
  ref: ObjectRef,
  owners: Iterable<ObjectRef | undefined>,
): ObjectRef {
  const kind = Object.hasOwn(kinds, ref.kind) ? kinds[ref.kind]! : undefined;
  const names = kind && written(kind);
  if (!names?.length || names.some((k) => Object.hasOwn(ref.params, k))) return ref;
  for (const before of owners) {
    if (!before || before.kind !== ref.kind) continue;
    if (asText(without(before.params, names)) !== asText(ref.params)) continue;
    const kept = names.filter((k) => Object.hasOwn(before.params, k));
    if (!kept.length) return ref;
    const params = { ...ref.params };
    for (const k of kept) params[k] = before.params[k]!;
    return { ...ref, params };
  }
  return ref;
}
