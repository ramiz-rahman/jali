/**
 * The packages' public entry points. A change to what "@jali/core" or "@jali/react" exports fails here, so it is made
 * on purpose: update the list, and the docs and changelog with it. "@jali/core/adapter" is for adapters: only its
 * shape is checked here (an explicit list of names).
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";
import * as core from "@jali/core";
import * as adapter from "@jali/core/adapter";
import * as react from "@jali/react";

describe("public API", () => {
  it("@jali/core exports exactly these values", () => {
    expect(Object.keys(core).sort()).toEqual([
      "altClick",
      "appOnly",
      "column",
      "copyLink",
      "createJali",
      "edgeScroll",
      "en",
      "keyBelongsToContent",
      "keyHint",
      "listCommands",
      "memoryLocation",
      "memoryStorage",
      "oneOf",
      "optional",
      "pane",
      "row",
      "runCommand",
      "sameRef",
      "tabs",
    ]);
  });

  it("@jali/react exports exactly these values", () => {
    expect(Object.keys(react).sort()).toEqual([
      "Activity",
      "ClientOnly",
      "IconButton",
      "JaliRoot",
      "JaliToasts",
      "JaliView",
      "KindIcon",
      "Menu",
      "PageBar",
      "PaneHeaderActions",
      "PaneLink",
      "Shelf",
      "appOnly",
      "definePage",
      "definePane",
      "keyBelongsToContent",
      "oneOf",
      "optional",
      "useActivity",
      "useCommands",
      "useCreateJali",
      "useFollowers",
      "useHeaderActions",
      "useHydrated",
      "useIsShown",
      "useJali",
      "useJaliEvent",
      "useJaliModel",
      "useJaliShortcut",
      "useJaliState",
      "useJaliTheme",
      "useLauncher",
      "usePane",
      "usePaneAttributes",
      "usePaneState",
      "usePaused",
      "useTitle",
      "useUnsaved",
    ]);
  });

  it("a workspace has exactly these members (src/tests/instance.test.ts lists its actions)", () => {
    const jali = core.createJali({
      panes: [{ kind: "note", title: "Note" }],
      layout: { kind: "note", params: {} },
      storage: core.memoryStorage(),
      moveFocus: false,
    });
    expect(Object.keys(jali).sort()).toEqual([
      "actions",
      "destroy",
      "dialogs",
      "docks",
      "get",
      "getLayout",
      "href",
      "keymap",
      "kinds",
      "messages",
      "model",
      "on",
      "presets",
      "setLayout",
      "start",
      "subscribe",
    ]);
  });

  it("the layout namespace, in @jali/core/adapter, is the pure tree API", () => {
    expect(Object.keys(adapter.layout).sort()).toMatchSnapshot();
  });

  it("an app reads its own state and model, not the engine's", () => {
    expectTypeOf<keyof core.JaliState>().toEqualTypeOf<
      | "layout"
      | "page"
      | "view"
      | "presetId"
      | "selection"
      | "settings"
      | "unsaved"
      | "activity"
      | "resizeMode"
    >();
    expectTypeOf<keyof core.JaliState["view"]>().toEqualTypeOf<"focused" | "zoomed" | "peek">();
    expectTypeOf<keyof core.JaliModel>().toEqualTypeOf<"panes" | "pane" | "paneOf" | "isShown">();
    expectTypeOf<keyof core.PaneOf>().toEqualTypeOf<
      | "id"
      | "ref"
      | "title"
      | "where"
      | "focused"
      | "box"
      | "selected"
      | "linkedTo"
      | "follows"
      | "kept"
      | "pinned"
    >();
    const jali = core.createJali({
      panes: [{ kind: "note", title: "Note" }],
      layout: { kind: "note", params: {} },
      storage: core.memoryStorage(),
      size: { width: 800, height: 600 },
      moveFocus: false,
    });
    expect(Object.keys(jali.get()).sort()).toEqual([
      "activity",
      "layout",
      "page",
      "presetId",
      "resizeMode",
      "selection",
      "settings",
      "unsaved",
      "view",
    ]);
    expect(Object.keys(jali.model()).sort()).toEqual(["isShown", "pane", "paneOf", "panes"]);
  });

  it("@jali/core/adapter lists its names: nothing reaches it by `export *` but the public API and the layout namespace", () => {
    const source = readFileSync(join(import.meta.dirname, "../../core/src/adapter.ts"), "utf8");
    expect([...source.matchAll(/^export (?:type )?\* .*$/gm)].map((m) => m[0])).toEqual([
      'export * from "./index";',
      'export * as layout from "./layout";',
    ]);
  });

  // The adapter entry is a contract for framework adapters, not a way into the core for tests: a name in it beyond the
  // public API is one an adapter, an entry of the package, the docs site, an example or the tooling (the size gate)
  // uses. A test reaches an
  // internal from its own module (../src/…), so the entry never grows for one.
  it("@jali/core/adapter lists only what something outside the core uses", () => {
    const root = join(import.meta.dirname, "../../..");
    const source = readFileSync(join(root, "packages/core/src/adapter.ts"), "utf8");
    const listed = [...source.matchAll(/export\s*(?:type\s*)?\{([^}]*)\}/g)].flatMap((m) =>
      m[1]!
        .split(",")
        .map((s) =>
          s
            .trim()
            .replace(/^type /, "")
            .split(/\s+as\s+/)
            .at(-1)!
            .trim(),
        )
        .filter(Boolean),
    );
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        if (e.isDirectory()) return e.name === "node_modules" || e.name === "dist" ? [] : files(p);
        return /\.(tsx?|mdx)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
      });
    const users = [
      "packages/react/src",
      "packages/jali/src",
      "apps/docs/src",
      "tooling",
      ...readdirSync(join(root, "examples")).map((e) => `examples/${e}/src`),
    ]
      .map((d) => join(root, d))
      .filter((d) => existsSync(d))
      .flatMap(files)
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const unused = listed.filter((name) => !new RegExp(`\\b${name}\\b`).test(users));
    expect(unused).toEqual([]);
  });

  it("a URL writer reads the address's share of the state, not the workspace's whole state", () => {
    expectTypeOf<Parameters<core.UrlWriter["write"]>[0]>().toEqualTypeOf<() => core.UrlState>();
    expectTypeOf<keyof core.UrlState>().toEqualTypeOf<"layout" | "view" | "presetId" | "page">();
    const seen: string[][] = [];
    const jali = core.createJali({
      panes: [{ kind: "note", title: "Note" }],
      layout: { kind: "note", params: {} },
      url: { write: (state, mode) => mode !== "none" && seen.push(Object.keys(state())) },
      storage: core.memoryStorage(),
      size: { width: 800, height: 600 },
      moveFocus: false,
    });
    jali.actions.toggleZoom();
    expect(seen.length).toBeGreaterThan(0);
    for (const keys of seen) expect(keys.sort()).toEqual(["layout", "page", "presetId", "view"]);
  });
});
