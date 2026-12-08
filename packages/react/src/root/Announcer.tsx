import { useEffect, useRef, useState } from "react";
import type { JaliStore } from "@jali/core/adapter";
import { useIsomorphicLayoutEffect } from "../layout-effect";
import { useStore } from "../state/context";

/** The last announcement each instance's region read, so a region that mounts again (it moves into a full-screen
 *  pane and back) never reads it a second time. */
const read = /* @__PURE__ */ new WeakMap<JaliStore, number>();

/** Messages read as one, each a sentence: a full stop between them where one has none ("Showing launch 1958 ALP.
 *  Showing rocket Vanguard"), so a screen reader pauses as the store's own joins do (state/store.ts). */
const sentences = (texts: readonly string[]) =>
  texts.reduce((all, t) => (all ? `${all}${/[.!?…]$/.test(all) ? "" : "."} ${t}` : t), "");

/**
 * One polite live region for every layout change. It hears each announcement as the store makes it, not only the
 * last of a render: messages said in one go (a close and the focus that follows) are read together, a repeat is
 * read again (the region clears, then speaks), and one said before it mounted is read once it does, but never one
 * it already read.
 */
export function Announcer() {
  const store = useStore();
  const [shown, setShown] = useState("");
  const inFlight = useRef<{ texts: string[]; seq: number } | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (!shown || !inFlight.current) return;
    read.set(store, inFlight.current.seq);
    inFlight.current = null;
  }, [shown, store]);
  useEffect(() => {
    let { seq, text } = store.get().announcement;
    let pending: string[] = seq > (read.get(store) ?? 0) ? [text] : [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const speak = () => {
      setShown("");
      clearTimeout(timer);
      timer = setTimeout(() => {
        inFlight.current = { texts: pending, seq };
        setShown(sentences(pending));
        pending = [];
      }, 30);
    };
    if (pending.length) speak();
    const off = store.subscribe(() => {
      const a = store.get().announcement;
      if (a.seq === seq) return;
      ({ seq, text } = a);
      // A batch whose timer just fired may not have committed to the DOM yet; clearing the region now would drop it
      // before any screen reader sees it, so pull it back into pending and read both together.
      if (inFlight.current) {
        pending = [...inFlight.current.texts, ...pending];
        inFlight.current = null;
      }
      // The same words twice in one go are said once; at most the last few are kept.
      if (!pending.includes(text)) pending = [...pending, text].slice(-3);
      speak();
    });
    return () => {
      off();
      clearTimeout(timer);
      inFlight.current = null;
    };
  }, [store]);
  return (
    <div
      className="jali-sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="announcer"
    >
      {shown}
    </div>
  );
}
