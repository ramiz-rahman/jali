// @vitest-environment node
/**
 * Docks and server rendering: a returning reader left a dock open on their device. The server can't know it, so the
 * first render in the browser must be the server's (no dock), and the dock comes back after hydration with no mismatch.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createJali, memoryStorage, pane, row, type StoragePort } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, definePane } from "@jali/react";
import { dock, docks, useDock } from "../src/docks/feature";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <p>Body of note {params.id}</p>,
});

const assistant = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 240, comfortable: 320 },
  Component: () => <p data-testid="assistant">Assistant body</p>,
});

const make = (storage: StoragePort) =>
  createJali({
    panes: [note, assistant],
    layout: row(pane(note({ id: 1 }), { id: "n1" })),
    features: [docks([dock("assistant", assistant({}), { at: "right" })])],
    storage,
    size: { width: 1200, height: 800 },
  });

/** jsdom (the unit tests' DOM), typed as far as this test uses it: the repo has no `@types/jsdom`. */
type JsdomCtor = new (
  html: string,
  options: { url: string; pretendToBeVisual: boolean },
) => { window: Window & { close(): void } };

/**
 * A browser for the rest of the test: jsdom's window as the globals React and Jali read, a reader on Windows in a
 * browser that can pop panes out (Document Picture-in-Picture, a secure page). Returns the restore.
 */
async function browser(html: string): Promise<{ root: HTMLElement; restore: () => void }> {
  const jsdom = "jsdom";
  const { JSDOM } = (await import(/* @vite-ignore */ jsdom)) as { JSDOM: JsdomCtor };
  const dom = new JSDOM(`<!doctype html><html><body><div id="root">${html}</div></body></html>`, {
    url: "https://jali.test/",
    pretendToBeVisual: true,
  });
  const win = dom.window as unknown as Window & Record<string, unknown>;
  Object.defineProperty(win.navigator, "platform", { value: "Win32", configurable: true });
  Object.defineProperty(win, "isSecureContext", { value: true, configurable: true });
  Object.defineProperty(win, "documentPictureInPicture", {
    value: { requestWindow: async () => win, window: null },
    configurable: true,
  });
  win.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  win.matchMedia ??= () =>
    ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    }) as unknown as MediaQueryList;
  const g = globalThis as Record<string, unknown>;
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const put = (key: string, value: unknown) => {
    if (!saved.has(key)) saved.set(key, Object.getOwnPropertyDescriptor(g, key));
    Object.defineProperty(g, key, { value, configurable: true, writable: true });
  };
  for (const key of Object.getOwnPropertyNames(win)) {
    if (key in g && !["window", "document", "navigator", "self", "location"].includes(key))
      continue;
    try {
      put(key, (win as Record<string, unknown>)[key]);
    } catch {
      // A property jsdom won't hand over: React and Jali don't need it.
    }
  }
  for (const key of ["window", "self"]) put(key, win);
  put("IS_REACT_ACT_ENVIRONMENT", true);
  return {
    root: win.document.getElementById("root") as unknown as HTMLElement,
    restore() {
      for (const [key, d] of saved) {
        if (d) Object.defineProperty(g, key, d);
        else delete g[key];
      }
      dom.window.close();
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("docks and server rendering", () => {
  it("hydrates a returning reader's open dock without a mismatch, then shows it", async () => {
    const kept = memoryStorage();
    const before = make(kept);
    before.docks.open("assistant");
    expect(before.docks.get("assistant")?.open).toBe(true);
    // As the mounted instance's saving does (docks' start()): this one was never mounted.
    const store = storeOf(before);
    store.env.docks!.persist(kept, store.get().docks!);
    before.destroy();

    // The server has no device storage: no dock.
    const html = renderToString(<JaliRoot jali={make(memoryStorage())} />);
    expect(html).not.toContain("Assistant body");

    const { root, restore } = await browser(html);
    try {
      const { hydrateRoot } = await import("react-dom/client");
      const recoverable = vi.fn();
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const client = make(kept);
      const page = await act(async () =>
        hydrateRoot(root, <JaliRoot jali={client} />, { onRecoverableError: recoverable }),
      );
      expect(recoverable).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
      // After hydration, what the device kept: the dock is open again.
      expect(root.querySelector('[data-testid="assistant"]')).not.toBeNull();
      await act(async () => page.unmount());
      client.destroy();
    } finally {
      restore();
    }
  });

  it("hydrates on a phone, where the dock is a sheet, with a button that says where it is", async () => {
    const phone = () =>
      createJali({
        panes: [note, assistant],
        layout: row(pane(note({ id: 1 }), { id: "n1" }), pane(note({ id: 2 }), { id: "n2" })),
        features: [docks([dock("assistant", assistant({}), { at: "right", open: true })])],
        storage: memoryStorage(),
      });
    const Button = () => <button type="button">Assistant: {useDock("assistant")?.place}</button>;
    const app = (jali: ReturnType<typeof phone>) => (
      <JaliRoot jali={jali}>
        <Button />
        <JaliView />
      </JaliRoot>
    );
    const html = renderToString(app(phone()));
    expect(html).toContain("right</button>");

    const { root, restore } = await browser(html);
    try {
      Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
      Object.defineProperty(window, "innerHeight", { value: 780, configurable: true });
      const { hydrateRoot } = await import("react-dom/client");
      const recoverable = vi.fn();
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const client = phone();
      const page = await act(async () =>
        hydrateRoot(root, app(client), { onRecoverableError: recoverable }),
      );
      expect(recoverable).not.toHaveBeenCalled();
      expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([]);
      errors.mockRestore();
      await act(async () => {
        storeOf(client).measure({
          area: { width: 378, height: 768 },
          dir: "ltr",
          hinge: undefined,
        });
        storeOf(client).measurePage({ width: 378, height: 768 });
      });
      expect(root.querySelector("button")!.textContent).toBe("Assistant: sheet");
      await act(async () => page.unmount());
      client.destroy();
    } finally {
      restore();
    }
  });
});
