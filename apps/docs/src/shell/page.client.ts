/** "Copy page" in a page's header (./Page.tsx: `[data-copy-page]`, the address of the page's Markdown copy). */
import { copyText, showCopied } from "../client/clipboard";

export function initCopyPage() {
  document.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLElement>("[data-copy-page]");
    if (!button) return;
    const md = fetch(button.dataset.copyPage!).then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.text();
    });
    void copyText(md)
      .catch(() => false)
      .then((ok) => showCopied(button, ok, { text: "Copy page" }));
  });
}

/** Some browsers leave a fragment inside a closed details element hidden. */
export function initParameterLinks() {
  if (!document.querySelector(".ref-children")) return;
  const reveal = () => {
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.classList.contains("ref-param")) return;
    let group = target.closest<HTMLDetailsElement>("details:not([open])");

    while (group) {
      group.open = true;
      group = target.closest<HTMLDetailsElement>("details:not([open])");
    }
    target.scrollIntoView({ behavior: "instant" });
  };
  // Reload can restore a scroll position before the browser resolves :target.
  window.addEventListener("pageshow", reveal, { once: true });
  window.addEventListener("hashchange", reveal);
}
