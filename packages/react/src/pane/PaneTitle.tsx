import type { NodeId, PaneActivity, PaneNode } from "@jali/core";
import type { ComponentType } from "react";
import { Activity } from "./Activity";
import { FollowControl } from "./FollowControl";
import { KindIcon } from "./icons";
import { UnsavedMark } from "./Unsaved";
import { ICON } from "../icons/sized";
import type { JaliIcon } from "../icons/types";

interface Props {
  node: PaneNode;
  /** The role it fills in a curated page: its icon, and the shown title beside the role's name. */
  role: { icon: JaliIcon } | undefined;
  /** The title's DOM id, which names the pane's region. */
  id: string;
  title: string;
  shows: string;
  /** The rename field, shown in the title's place while it is renamed. */
  field: ComponentType<{ pane: NodeId; title: string }> | undefined;
  renaming: boolean;
  dirty: boolean;
  activity: PaneActivity | undefined;
  bare: boolean;
  /** The "Opened" badge's text, when the pane was opened by a link and the boundary is a tint. */
  badge: string | undefined;
  /** Opens the rename field if the title can be renamed now; says whether it did. */
  rename: () => boolean;
}

/** A pane's title, and what is said beside it, for a pane on its own (a tab strip names its panes itself). */
export function PaneTitle(props: Props) {
  const { node, role, title, shows, field: Field, badge, rename } = props;
  return (
    <div className="jali-pane-title">
      {role ? <role.icon {...ICON.title} aria-hidden /> : <KindIcon kind={node.ref.kind} />}
      <h2
        id={props.id}
        onDoubleClick={(e) => {
          // A title that can be renamed opens the field; anywhere else in the header maximises.
          if (rename()) e.stopPropagation();
        }}
      >
        {props.renaming && Field ? <Field pane={node.id} title={title} /> : title}
      </h2>
      {role && shows !== title ? <span className="jali-pane-sub">{shows}</span> : null}
      {props.dirty ? <UnsavedMark labelled /> : null}
      <Activity activity={props.activity} />
      {props.bare ? null : <FollowControl node={node} />}
      {badge === undefined ? null : <span className="jali-badge jali-badge-opened">{badge}</span>}
    </div>
  );
}
