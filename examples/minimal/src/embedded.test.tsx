/**
 * The minimal app's notes, embedded in a host page instead of being the page: two instances side by side, as an app
 * with Jali in two of its own panels has them. The host owns the address (its router), the theme and the reading
 * direction, so each instance is told whose they are.
 */
import { act, createContext, useContext, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  createJali,
  memoryStorage,
  row,
  type HistoryMode,
  type JaliOptions,
  type UrlState,
  type UrlWriter,
} from "jali-layout";
import { persistLayout } from "jali-layout/persist";
import {
  JaliRoot,
  JaliToasts,
  PaneHeaderActions,
  PaneLink,
  definePane,
  useCreateJali,
} from "jali-layout/react";
import { routerLocation, urlSync } from "jali-layout/url";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Note {params.id}</p>,
});

/** The host's router: Jali writes the layout into it, and its own address is what "Copy link" copies. */
function hostRouter() {
  const writes: { state: UrlState; mode: HistoryMode }[] = [];
  const writer: UrlWriter = {
    write: (state, mode) => void writes.push({ state: state(), mode }),
    href: () => "https://host.example/desk?notes=2",
  };
  return { writes, writer };
}

const mounted: Root[] = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((r) => r.unmount()));
  document.body.replaceChildren();
  document.documentElement.removeAttribute("data-theme");
});

/** One instance in a panel of the host's page. */
function embed(options: Pick<JaliOptions, "id" | "label" | "url">) {
  const jali = createJali({
    panes: [note],
    layout: row(note({ id: 1 }), note({ id: 2 })),
    ...options,
    // The host page has its own theme and reads right to left; panes sit closer than Jali's default.
    pageTheme: false,
    dir: "rtl",
    gap: 2,
    size: { width: 900, height: 600 },
  });
  const panel = document.body.appendChild(document.createElement("div"));
  const root = createRoot(panel);
  mounted.push(root);
  act(() => root.render(<JaliRoot jali={jali} />));
  return { jali, panel };
}

describe("the minimal app's notes, embedded twice in a host page", () => {
  it("names each instance's landmark, and keeps their ids apart", () => {
    const orders = embed({ id: "orders", label: "Orders" });
    const notes = embed({ id: "notes", label: "Notes" });
    const names = [...document.querySelectorAll('[role="region"], section[aria-label]')]
      .map((el) => el.getAttribute("aria-label"))
      .filter((name) => name === "Orders" || name === "Notes");
    expect(new Set(names)).toEqual(new Set(["Orders", "Notes"]));
    const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(orders.panel.querySelector('[id^="orders"]')).not.toBeNull();
    expect(notes.panel.querySelector('[id^="notes"]')).not.toBeNull();
  });

  it("leaves the page's theme to the host, and reads right to left with the host's gap", () => {
    const { panel } = embed({ id: "notes", label: "Notes" });
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    const root = panel.firstElementChild as HTMLElement;
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.style.getPropertyValue("--jali-gap")).toBe("2px");
  });

  it("writes its layout through the host's router, which gives the link to copy", () => {
    const router = hostRouter();
    const { jali } = embed({ id: "notes", label: "Notes", url: router.writer });
    act(() => void jali.actions.openBeside(jali.model().panes[1]!.id, note({ id: 3 })));
    const last = router.writes.at(-1);
    expect(last?.mode).toBe("push");
    expect(JSON.stringify(last?.state.layout)).toContain('"id":3');
    expect(jali.href()).toBe("https://host.example/desk?notes=2");
  });

  it("portals pane header controls through PaneHeaderActions with local React context intact", () => {
    const DraftContext = createContext({ dirty: false, save: () => {} });
    function SaveButton() {
      const { dirty, save } = useContext(DraftContext);
      return (
        <button type="button" disabled={!dirty} onClick={save}>
          Save
        </button>
      );
    }
    const editable = definePane("editable", {
      title: "Draft",
      Component: () => {
        const [dirty, setDirty] = useState(true);
        return (
          <DraftContext.Provider value={{ dirty, save: () => setDirty(false) }}>
            <PaneHeaderActions>
              <SaveButton />
            </PaneHeaderActions>
            <p>{dirty ? "unsaved" : "saved"}</p>
          </DraftContext.Provider>
        );
      },
    });
    const jali = createJali({
      panes: [editable],
      layout: editable({}),
      pageTheme: false,
      size: { width: 600, height: 400 },
    });
    const panel = document.body.appendChild(document.createElement("div"));
    const root = createRoot(panel);
    mounted.push(root);
    act(() => root.render(<JaliRoot jali={jali} />));
    const save = panel.querySelector<HTMLButtonElement>(".jali-pane-tools button")!;
    expect(save.disabled).toBe(false);
    act(() => save.click());
    expect(save.disabled).toBe(true);
    expect(panel.textContent).toContain("saved");
  });

  it("persists layouts, connects routerLocation, and renders JaliToasts, PaneLink and useCreateJali", () => {
    const storage = memoryStorage();
    let search = "";
    const listeners = new Set<() => void>();
    const location = routerLocation({
      search: () => search,
      href: () => `https://host.example/${search}`,
      navigate: (next) => {
        search = next;
        for (const fn of listeners) fn();
      },
      listen: (fn) => {
        listeners.add(fn);
        return () => void listeners.delete(fn);
      },
    });
    const linked = definePane("linked", {
      params: { id: Number },
      title: ({ id }) => `Note ${id}`,
      Component: ({ params }) => <PaneLink to={linked({ id: params.id + 1 })}>Next</PaneLink>,
    });

    function EmbeddedApp() {
      const jali = useCreateJali(() =>
        createJali({
          panes: [linked],
          layout: row(linked({ id: 1 }), linked({ id: 2 })),
          features: [persistLayout(), urlSync({ location })],
          storage,
          pageTheme: false,
          size: { width: 900, height: 600 },
        }),
      );
      return <JaliRoot jali={jali} overlays={<JaliToasts />} />;
    }

    const panel = document.body.appendChild(document.createElement("div"));
    const root = createRoot(panel);
    mounted.push(root);
    act(() => root.render(<EmbeddedApp />));

    const next = panel.querySelector<HTMLButtonElement>("[data-jali-link]")!;
    act(() => next.click());
    expect(panel.querySelectorAll("[data-pane]").length).toBeGreaterThanOrEqual(2);
    expect(storage.get("layout")).toContain('"v":1');
  });
});
