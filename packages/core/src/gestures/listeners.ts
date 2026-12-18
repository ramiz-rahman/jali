import { listen } from "../dom/listen";

/** Follow a drag even when the grip could not capture the pointer. */
export function trackDrag(
  move: (event: PointerEvent) => void,
  up: (event: PointerEvent) => void,
  cancel: (event: PointerEvent) => void,
  key: (event: KeyboardEvent) => void,
) {
  const off = [
    listen(window, "pointermove", move),
    listen(window, "pointerup", up),
    listen(window, "pointercancel", cancel),
    listen(window, "keydown", key, true),
  ];
  return () => off.forEach((stop) => stop());
}
