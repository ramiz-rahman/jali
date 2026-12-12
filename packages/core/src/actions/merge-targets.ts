import type { NodeId } from "../layout/types";
import type { Snapshot } from "../state/commit/outcome";
import { messagesOf } from "../state/messages";
import { destinations } from "./tabs";

/** A pane or stack the focused pane can join as a tab, by title. */
export interface MergeTarget {
  id: NodeId;
  label: string;
  hint: string;
}

/** Panes and stacks on screen that `source` can join. Excludes itself and its own stack. */
export function mergeTargets({ s, m, env }: Snapshot, source = s.view.focused): MergeTarget[] {
  return source
    ? destinations(m, source).map((id) => {
        const stack = m.stackOf(id);
        const { chooser } = messagesOf(m);
        if (stack)
          return {
            id,
            label: stack.children.map((c) => env.kinds.title(c.ref)).join(" · "),
            hint: chooser.stackHint(stack.children.length),
          };
        const { ref } = m.pane(id)!;
        return {
          id,
          label: env.kinds.title(ref),
          hint: env.kinds.isTransient(ref) ? chooser.newPaneHint : ref.kind,
        };
      })
    : [];
}
