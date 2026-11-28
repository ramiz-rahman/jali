// @vitest-environment node
/** Whether a browser is there is read when an instance is made, not when the module loads. */
import { afterEach, expect, it } from "vite-plus/test";
import { resolveOptions } from "../src/create-jali";

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

it("keeps to localStorage when the window arrives after the module was imported", () => {
  expect("window" in globalThis).toBe(false);
  const kept = new Map<string, string>();
  Object.assign(globalThis, {
    window: {},
    localStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => kept.set(k, v),
    },
  });
  resolveOptions({ panes: [], id: "app" }).store.storage?.set("layout", "x");
  expect(kept.get("app:layout")).toBe("x");
});
