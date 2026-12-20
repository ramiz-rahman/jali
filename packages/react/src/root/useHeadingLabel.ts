import { useEffect, useMemo, useState } from "react";
import { elementById } from "@jali/core/adapter";
import { useStore } from "../state/context";

/**
 * The instance's name for the landmarks inside it: `<JaliRoot aria-label>`, else the text of the heading
 * `aria-labelledby` points at, read once the heading is in the page and again when it changes.
 */
export function useHeadingLabel(label: string | undefined, by: string | undefined) {
  const store = useStore();
  const [heading, setHeading] = useState<string>();
  useEffect(() => {
    if (!by) return setHeading(undefined);
    const find = () => elementById(store.dom.root(), by);
    const read = () => setHeading(find()?.textContent?.trim() || undefined);
    read();
    const el = find();
    if (!el || typeof MutationObserver === "undefined") return;
    const watch = new MutationObserver(read);
    watch.observe(el, { characterData: true, childList: true, subtree: true });
    return () => watch.disconnect();
  }, [store, by]);
  return useMemo(
    () => ({ label: label?.trim() || heading, by: label?.trim() ? undefined : by }),
    [label, heading, by],
  );
}
