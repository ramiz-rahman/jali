import { can, type Chrome, type JaliStore } from "@jali/core/adapter";
import type { NodeId } from "@jali/core";
import { partOf } from "../features/feature-parts";
import { useStore } from "../state/context";
import { useUi } from "../state/select";
import { titleId } from "../dom/ids";
import { FollowControl } from "./FollowControl";
import { PaneIcon, PaneMarks } from "./face";
import { useFrame } from "./frame-context";

/** Opens the rename field if the title can be renamed now (never in a page's Single view); says whether it did. */
function startRename(store: JaliStore, id: NodeId, chrome: Chrome) {
  if (!chrome.rename || !can(store, "startRename", id).ok) return false;
  store.actions.startRename(id);
  return true;
}

/**
 * A pane's title, and what is said beside it, for a pane on its own (a tab strip names its panes itself). `role`: it
 * fills a role in the curated page on screen, so what it shows goes beside the role's name. `badge`: the "Opened"
 * badge's text, when a link opened it and the boundary is a tint.
 */
export function PaneTitle({ role, badge }: { role: boolean; badge: string | undefined }) {
  const store = useStore();
  const { node, face, chrome } = useFrame();
  const { id } = node;
  const { title, shows } = face;
  // The rename field, if the instance has renaming (rename()), in the title's place while it is renamed.
  const Field = partOf(store.env, "renameField");
  const renaming = useUi((s) => s.renaming?.pane === id, undefined, !!Field);
  return (
    <div className="jali-pane-title" data-activity={face.activity}>
      <PaneIcon node={node} at="title" />
      <h2
        id={titleId(store.dom.id, id)}
        // An error draws no dot: the title takes its colour, and its tooltip says what is wrong (pane.css).
        title={face.activity === "error" ? store.messages.pane.error : undefined}
        onDoubleClick={(e) => {
          // A title that can be renamed opens the field; anywhere else in the header maximises.
          if (startRename(store, id, chrome)) e.stopPropagation();
        }}
      >
        {renaming && Field ? <Field pane={id} title={title} /> : title}
      </h2>
      {role && shows !== title ? <span className="jali-pane-sub">{shows}</span> : null}
      <PaneMarks face={face} labelled />
      {chrome.follow && (node.linkedTo || node.kept) ? <FollowControl node={node} /> : null}
      {badge === undefined ? null : <span className="jali-badge jali-badge-opened">{badge}</span>}
    </div>
  );
}
