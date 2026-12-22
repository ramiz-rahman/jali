/**
 * Gives Jali's own elements the inline style a server's HTML named. A strict `style-src` drops style attributes, and an
 * adapter, hydrating, takes the server's to be there and writes none: without `position` a divider covers the panes.
 * Such a policy allows what a script sets, and this does. Where the browser took the attribute, nothing changes. Only
 * Jali's: the app's elements are what the policy is there for.
 */
export function ownStyles(): void {
  for (const el of document.querySelectorAll<HTMLElement>(
    ":is([class^=jali-],[data-jali],[data-jali-layer],[data-jali-overlays])[style]",
  ))
    if (!el.style.length) el.style.cssText = el.getAttribute("style")!;
}
