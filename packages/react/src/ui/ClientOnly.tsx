import type { ReactNode } from "react";
import { useHydrated } from "../state/ssr";

/**
 * Its children in the browser only: nothing on a server or while the page hydrates, then the children. Wrap
 * `<JaliRoot>` in it on a page a server renders (Next, Astro, Remix): Jali measures its box to fit its panes, which a
 * server can't, so it mounts once the page is in the browser. The page around it is in the server's HTML.
 *
 *   <ClientOnly><JaliRoot jali={jali} /></ClientOnly>
 */
export function ClientOnly({ children }: { children?: ReactNode }) {
  return <>{useHydrated() ? children : null}</>;
}
