/**
 * Events beside the stores: something that happens, not a value that is. Each `emit` reaches the listeners there at
 * that moment, and nothing is kept, so a listener that comes later hears only what happens after it.
 */
export interface Events<T> {
  emit(value: T): void;
  /** Listen; returns the way to stop. */
  on(listener: (value: T) => void): () => void;
}

export function createEvents<T>(): Events<T> {
  const listeners = new Set<(value: T) => void>();
  return {
    // A copy: a listener may stop listening while being called.
    emit: (value) => Array.from(listeners).forEach((l) => l(value)),
    on(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}
