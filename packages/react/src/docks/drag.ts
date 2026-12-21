import type { JaliStore } from "@jali/core/adapter";
import { listen } from "../dom/attrs";

/** Start a window-level pointer drag registered with `store.gesture` so `destroy()` cleans up listeners. */
export function startPointerDrag(
  store: JaliStore,
  onMove: (ev: globalThis.PointerEvent) => void,
): void {
  const stop = () => {
    offMove();
    offUp();
    offCancel();
    off();
  };
  const off = store.gesture(stop);
  const offMove = listen(window, "pointermove", onMove);
  const offUp = listen(window, "pointerup", stop);
  const offCancel = listen(window, "pointercancel", stop);
}
