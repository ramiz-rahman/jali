import { paneDomId } from "@jali/core/adapter";
import type { PaneNode } from "@jali/core";
import { PaneIcon, PaneMarks, usePaneFace } from "../pane/face";
import { useStore } from "../state/context";
import { useModelValue } from "../state/select";
import { revealInList } from "../dom/scroll";

/** One pane in Single view's switcher. */
export function SwitcherItem({
  node,
  selected,
  inView,
}: {
  node: PaneNode;
  selected: boolean;
  inView?: boolean | undefined;
}) {
  const face = usePaneFace(node);
  const tucked = useModelValue((m) => !!m.tuckOf(node.id));
  const store = useStore();
  const dirty = !!face.unsaved;
  return (
    <button
      type="button"
      {...face.attributes}
      role="tab"
      className={`jali-switch-item${selected ? " is-active" : ""}${tucked ? " is-tucked" : ""}`}
      // In stacked view both panes on screen are selected (the list says it is multi-selectable).
      aria-selected={selected || !!inView}
      aria-controls={paneDomId(store.dom.id, node.id)}
      tabIndex={selected ? 0 : -1}
      data-tucked={tucked || undefined}
      data-in-view={inView || undefined}
      data-unsaved={dirty || undefined}
      data-activity={face.activity}
      aria-description={dirty ? store.messages.pane.unsaved : undefined}
      onClick={() => store.actions.focusPane(node.id)}
      ref={selected ? revealInList : undefined}
      // An arrow key's focus too: it moves with preventScroll, so it comes into the list here.
      onFocus={(e) => revealInList(e.currentTarget)}
    >
      <PaneIcon node={node} at="tab" />
      <span className="jali-switch-title">{face.title}</span>
      <PaneMarks face={face} />
    </button>
  );
}
