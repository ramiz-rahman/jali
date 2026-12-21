/** What the panes say when the room changes them: core's rules and words (room-words.ts), said as the layout shows it. */
import { useEffect, useRef } from "react";
import { foldWords, stackWords, type JaliStore, type ModelGeometry } from "@jali/core/adapter";

/** Says which panes folded into tabs, or unfolded, when the room changed. Only a change of room: an action that folds
 *  says so itself. */
export function useFoldAnnouncements(
  store: JaliStore,
  m: ModelGeometry,
  area: { width: number; height: number },
  roomBox: { room: string | null },
) {
  const prev = useRef<string[] | null>(null);
  useEffect(() => {
    const room = `${area.width}x${area.height}`;
    if (prev.current !== null && area.width > 0 && roomBox.room !== room) {
      const said = foldWords(prev.current, store.model(), store.messages.announcements);
      if (said) store.announce(said);
    }
    prev.current = m.folded;
    roomBox.room = room;
  });
}

/** Says once when two panes stack, naming them. */
export function useStackAnnouncement(store: JaliStore, m: ModelGeometry, shown: boolean) {
  const key = shown && m.stacked ? `${m.stacked.top} ${m.stacked.bottom}` : "";
  const was = useRef("");
  useEffect(() => {
    const said =
      key && key !== was.current && stackWords(store.model(), store.messages.announcements);
    if (said) store.announce(said);
    was.current = key;
  }, [store, key]);
}
