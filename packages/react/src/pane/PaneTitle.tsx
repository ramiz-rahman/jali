import type { NodeId, PaneNode } from "@jali/core";
import type { ComponentType } from "react";
import { FollowControl } from "./FollowControl";
import { PaneIcon, PaneMarks, type PaneFace } from "./face";
import { useUi } from "../state/select";

interface Props {
  node: PaneNode;
  /** It fills a role in the curated page on screen: what it shows goes beside the role's name. */
  role: boolean;
  /** The title's DOM id, which names the pane's region. */
  id: string;
  face: PaneFace;
  /** The rename field, shown in the title's place while it is renamed. */
  field: ComponentType<{ pane: NodeId; title: string }> | undefined;
  /** The Following / Kept toggle shows (`Chrome.follow`). */
  follow: boolean;
  /** The "Opened" badge's text, when the pane was opened by a link and the boundary is a tint. */
  badge: string | undefined;
  /** Opens the rename field if the title can be renamed now; says whether it did. */
  rename: () => boolean;
}

/** A pane's title, and what is said beside it, for a pane on its own (a tab strip names its panes itself). */
export function PaneTitle(props: Props) {
  const { node, role, face, field: Field, badge, rename } = props;
  const { title, shows } = face;
  const renaming = useUi((s) => s.renaming?.pane === node.id);
  return (
    <div className="jali-pane-title">
      <PaneIcon node={node} at="title" />
      <h2
        id={props.id}
        onDoubleClick={(e) => {
          // A title that can be renamed opens the field; anywhere else in the header maximises.
          if (rename()) e.stopPropagation();
        }}
      >
        {renaming && Field ? <Field pane={node.id} title={title} /> : title}
      </h2>
      {role && shows !== title ? <span className="jali-pane-sub">{shows}</span> : null}
      <PaneMarks face={face} labelled />
      {props.follow ? <FollowControl node={node} /> : null}
      {badge === undefined ? null : <span className="jali-badge jali-badge-opened">{badge}</span>}
    </div>
  );
}
