/**
 * The minimal app on a page a server renders (Next, Astro, Remix): the page's own HTML is the server's, and the
 * workspace mounts once the page is in the browser, in `<ClientOnly>`. Jali measures its box to fit its panes, which a
 * server can't. Until then the page shows a placeholder of its own, which `useHydrated()` takes away.
 */
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, row } from "jali-layout";
import { ClientOnly, JaliRoot, definePane, useHydrated } from "jali-layout/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Note {params.id}</p>,
});
const make = () =>
  createJali({ panes: [note], layout: row(note({ id: 1 })), size: { width: 900, height: 600 } });

/** The page: its heading, a placeholder the size of the workspace until it mounts, and the workspace. */
function Page() {
  return (
    <main>
      <h1>Notes</h1>
      {useHydrated() ? null : <div className="placeholder">Loading notes</div>}
      <ClientOnly>
        <JaliRoot jali={make()} />
      </ClientOnly>
    </main>
  );
}

const mounted: Root[] = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  document.body.replaceChildren();
});

describe("the minimal app on a page a server renders", () => {
  it("leaves the workspace out of the server's HTML, and mounts it once the page hydrates", () => {
    const html = renderToString(<Page />);
    expect(html).toContain("Notes");
    expect(html).toContain("Loading notes");
    expect(html).not.toContain("Note 1");

    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = html;
    const errors: unknown[] = [];
    act(() => {
      mounted.push(hydrateRoot(container, <Page />, { onRecoverableError: (e) => errors.push(e) }));
    });
    expect(errors).toEqual([]);
    expect(container.textContent).toContain("Note 1");
    expect(container.textContent).not.toContain("Loading notes");
  });
});
