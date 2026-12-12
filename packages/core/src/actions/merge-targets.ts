import type { NodeId } from "../layout/types";
import { refuse, type Snapshot } from "../state/commit/outcome";
import { messagesOf } from "../state/messages";
import { uses, type Step } from "./step";

/** Checking the command needs only ids. The chooser builds labels when it opens. */
function destinations(m: Snapshot["m"], source: NodeId) {
  const own = m.stackOf(source);
  return m.flatVisible.filter((id) => id !== source && !own?.children.some((c) => c.id === id));
}

/** ⌘K "Add to tabs of…" (with `chooser()`): the chooser opens on pane `id`'s targets (default: the focused pane). */
export const openMergeChooser: Step<[NodeId?]> = {
  check: (x, id = x.s.view.focused) =>
    !id
      ? refuse("unavailable")
      : destinations(x.m, id).length
        ? undefined
        : refuse("nothing-to-do"),
  control: uses("move"),
  run: ({ s }, id = s.view.focused!) => ({
    op: "patch",
    patch: { chooser: { kind: "merge", source: id } },
  }),
};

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
