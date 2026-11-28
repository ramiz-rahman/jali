import type { PaneNode } from "@jali/core";
import { memo, useMemo } from "react";
import { parseKeys, sameNode, sameRef, type PaneHost } from "@jali/core/adapter";
import type { PaneProps } from "../define";
import { PaneContext } from "./context";
import { useStore } from "../state/context";
import { useKept } from "../state/select";
import { useKeymap, paneHydration } from "../state/ssr";
import { DefaultLoading, PaneBoundary } from "./PaneBoundary";
import { HeaderControls, type HeaderSlot } from "./header-slot";

interface BodyProps {
  node: PaneNode;
  host: PaneHost;
  paused: boolean;
  focused: boolean;
  inPeek?: boolean;
  /** The header's slot for the content's own controls (useHeaderActions). */
  header?: HeaderSlot;
}

/** The pane's content. Memoised on what the kind actually sees, so divider drags don't re-render content. */
export const PaneBody = /* @__PURE__ */ memo(
  function PaneBody({ node, host, paused, focused, inPeek = false, header }: BodyProps) {
    const store = useStore();
    const { kinds } = useStore().env;
    const { messages } = useStore();
    const def = kinds.get(node.ref.kind);
    const params = useMemo(() => kinds.params(node.ref), [kinds, node.ref]);
    // The object it shows, the same in any key order: a new one clears a failure.
    const shows = useKept(node.ref, sameRef);
    const props = useMemo(
      (): PaneProps => ({
        params,
        node,
        paused,
        focused,
        inPeek,
        openBeside: host.openBeside,
        openHere: host.openHere,
        peek: host.peek,
        select: host.select,
        dismiss: host.dismiss,
      }),
      [params, node, paused, focused, inPeek, host],
    );
    // The peek sheet shows a node that is not in the layout: it has no state of its own to keep.
    const context = useMemo(
      () => ({
        id: inPeek ? null : node.id,
        host,
        props,
        ...(header && !inPeek ? { header } : {}),
      }),
      [inPeek, node.id, host, props, header],
    );
    if (!def) {
      return (
        <div className="jali-pane-missing" role="alert">
          <strong>{messages.pane.unknownKind(node.ref.kind)}</strong>
          <UnknownKindHelp />
        </div>
      );
    }
    // A ref its kind can't read (a required param missing, a value of the wrong type) never reaches the component:
    // the kind's Missing shows instead, or Jali's own message.
    const problems = kinds.problems(node.ref);
    const close = () => (inPeek ? store.actions.closePeek() : store.actions.close(node.id));
    const Missing = problems.length ? def.Missing : undefined;
    if (problems.length && !Missing) {
      return (
        <div className="jali-pane-missing" role="alert">
          <strong>{messages.pane.cantOpen(node.ref.kind)}</strong>
          <span>{messages.pane.cantOpenHelp(problems)}</span>
        </div>
      );
    }
    const Loading = def.Loading;
    return (
      <PaneContext.Provider value={context}>
        <PaneBoundary
          resetKey={shows}
          host={host}
          name={kinds.title(node.ref)}
          close={close}
          onError={(error) =>
            store.env.onPaneError?.(error, { pane: inPeek ? null : node.id, ref: node.ref })
          }
          loading={Loading ? <Loading {...props} /> : <DefaultLoading />}
          hydration={paneHydration(store)}
        >
          {Missing ? (
            <Missing {...props} problems={problems} close={close} />
          ) : (
            <def.Component {...props} />
          )}
          {/* Inside the boundary: a header control that throws or waits does so with its pane. */}
          {header && !inPeek ? <HeaderControls slot={header} /> : null}
        </PaneBoundary>
      </PaneContext.Provider>
    );
  },
  (a, b) =>
    a.host === b.host &&
    a.header === b.header &&
    a.node.id === b.node.id &&
    a.paused === b.paused &&
    a.focused === b.focused &&
    sameNode(a.node, b.node),
);

/**
 * How to open what's missing, with the palette's key. A part of its own: the key's label changes once the page has
 * hydrated, and the body around a pane's Suspense boundary must not re-render for that (state/ssr.ts).
 */
function UnknownKindHelp() {
  const keymap = useKeymap();
  return <span>{useStore().messages.pane.unknownKindHelp(keymap.format(parseKeys("Mod+K")))}</span>;
}
