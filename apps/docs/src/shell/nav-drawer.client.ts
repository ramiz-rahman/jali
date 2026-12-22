/** Scroll just the menu so the article and its hash target stay in place. */
function reveal(menu: HTMLElement, item: Element | null) {
  if (!item?.getClientRects().length) return;
  const bounds = menu.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  // For a section taller than the menu, keep its heading visible.
  if (rect.bottom > bounds.bottom) {
    menu.scrollTop += Math.min(rect.bottom - bounds.bottom + 16, rect.top - bounds.top);
  } else if (rect.top < bounds.top) menu.scrollTop -= bounds.top - rect.top + 16;
}

function revealCurrent(menu: HTMLElement) {
  reveal(menu, menu.querySelector('[aria-current="page"]'));
}

/** A section at the bottom of the menu can otherwise open entirely below the fold. */
function revealOnOpen(menu: HTMLElement) {
  menu.addEventListener("click", (event) => {
    const section = (event.target as Element).closest(".nav-heading")?.parentElement;
    if (!section || section.hasAttribute("open")) return;
    // Wait for the summary's default action, including keyboard activation.
    requestAnimationFrame(() => reveal(menu, section));
  });
}

/**
 * The nav as a drawer on a phone (./TopBar.tsx: `#nav-drawer`, a native <dialog>, opened by `[data-drawer-open]`):
 * it closes from its button, a press on the backdrop, or a link followed.
 */
export function initNavDrawer() {
  const sidebar = document.querySelector<HTMLElement>(".sidebar-inner");
  if (sidebar) {
    revealCurrent(sidebar);
    revealOnOpen(sidebar);
  }
  const drawer = document.querySelector<HTMLDialogElement>("#nav-drawer");
  const open = document.querySelector<HTMLButtonElement>("[data-drawer-open]");
  if (!drawer || !open) return;
  const menu = drawer.querySelector<HTMLElement>(".nav")!;
  revealOnOpen(menu);
  open.addEventListener("click", () => {
    drawer.showModal();
    revealCurrent(menu);
    open.setAttribute("aria-expanded", "true");
  });
  const desktop = matchMedia("(min-width: 768px)");
  desktop.addEventListener("change", () => {
    if (!desktop.matches) return;
    drawer.close();
    if (sidebar) revealCurrent(sidebar);
  });
  drawer.addEventListener("close", () => {
    open.setAttribute("aria-expanded", "false");
    if (!desktop.matches) open.focus({ preventScroll: true });
  });
  drawer.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (t === drawer || t.closest("[data-drawer-close]") || t.closest("a")) drawer.close();
  });
}
