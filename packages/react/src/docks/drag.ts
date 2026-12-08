import type { JaliStore } from "@jali/core/adapter";

/** Start a window-level pointer drag registered with `store.gesture` so `destroy()` cleans up listeners. */
export function startPointerDrag(
  store: JaliStore,
  onMove: (ev: globalThis.PointerEvent) => void,
): void {
  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
    off();
  };
  const off = store.gesture(stop);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}
