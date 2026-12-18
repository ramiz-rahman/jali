/** Keep removal paired with the original window, callback and capture phase. */
export function listen<K extends keyof WindowEventMap>(
  target: Window,
  type: K,
  listener: (event: WindowEventMap[K]) => void,
  capture = false,
) {
  target.addEventListener(type, listener, capture);
  return () => target.removeEventListener(type, listener, capture);
}

/** Install once per surface and detach when its last observer leaves. */
export function sharedListeners<T extends object>(start: (target: T) => () => void) {
  const active = new WeakMap<T, { count: number; stop: () => void }>();
  return (target: T) => {
    let entry = active.get(target);
    if (!entry) active.set(target, (entry = { count: 0, stop: start(target) }));
    entry.count++;
    return () => {
      if (!entry) return;
      const current = entry;
      entry = undefined;
      if (--current.count) return;
      active.delete(target);
      current.stop();
    };
  };
}
