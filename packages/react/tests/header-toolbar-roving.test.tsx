/**
 * Pane header actions as an APG toolbar with roving tabindex (#204): one Tab stop per pane header,
 * ←/→ (LTR and RTL) with wrap-around, Home/End, aria-disabled reachability, focus persistence on
 * re-entry, and automatic fallback when the active button stops rendering (narrow header or chrome change).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vite-plus/test";
import { column, createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import type { LayoutInput } from "@jali/core";
import { JaliRoot, definePane } from "@jali/react";
import { defaultFeatures, popOut, urlSync } from "./features";

let room = { header: 600, title: 200, wants: 120 };
const observers = new Set<() => void>();
const resize = () => act(() => observers.forEach((fn) => fn()));
const props = ["clientWidth", "clientHeight", "scrollWidth"] as const;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    fn: () => void;
    constructor(fn: () => void) {
      this.fn = () => fn();
    }
    observe() {
      observers.add(this.fn);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.fn);
    }
  } as unknown as typeof ResizeObserver;

  const size = (el: HTMLElement, prop: (typeof props)[number]) => {
    if (el.classList.contains("jali-layout")) return prop === "clientHeight" ? 1200 : 2400;
    if (prop === "clientHeight") return 0;
    if (el.classList.contains("jali-pane-header")) return prop === "clientWidth" ? room.header : 0;
    if (el.tagName === "H2" && el.closest(".jali-pane-title"))
      return prop === "scrollWidth" ? room.wants : room.title;
    return 0;
  };
  for (const prop of props) {
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get(this: HTMLElement) {
        return size(this, prop);
      },
    });
  }
});

afterAll(() => {
  for (const prop of props)
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[prop];
});

afterEach(() => {
  cleanup();
  observers.clear();
  room = { header: 600, title: 200, wants: 120 };
});

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <button type="button">Body {params.id}</button>,
});

const make = (
  layout: LayoutInput,
  opts: {
    dir?: "rtl";
    pop?: boolean;
    paneCap?: number;
    actionsLabel?: (title: string) => string;
  } = {},
) =>
  createJali({
    panes: [note],
    layout,
    features: [
      ...defaultFeatures(),
      urlSync({ location: memoryLocation() }),
      ...(opts.pop ? [popOut()] : []),
    ],
    storage: memoryStorage(),
    size: { width: 2400, height: 1200 },
    ...(opts.paneCap ? { settings: { paneCap: opts.paneCap } } : {}),
    moveFocus: false,
    phone: { below: 0 },
    ...(opts.dir ? { dir: opts.dir } : {}),
    ...(opts.actionsLabel ? { messages: { pane: { actions: opts.actionsLabel } } } : {}),
  });

const two = () => row(pane(note({ id: 1 }), { id: "a" }), pane(note({ id: 2 }), { id: "b" }));

const toolbarOf = (id: string) =>
  document.querySelector<HTMLElement>(`section[data-pane="${id}"] .jali-pane-actions`)!;

const buttonsOf = (id: string) => [
  ...toolbarOf(id).querySelectorAll<HTMLButtonElement>(".jali-pane-action"),
];

const stopsOf = (id: string) =>
  buttonsOf(id)
    .filter((b) => b.tabIndex === 0)
    .map((b) => b.dataset.action);

const press = (key: string, init: object = {}) =>
  fireEvent.keyDown(document.activeElement!, { key, ...init });

describe("header action toolbar", () => {
  it("exposes role=toolbar with an accessible label and exactly one Tab stop per pane", () => {
    render(<JaliRoot jali={make(two())} />);
    const bar = toolbarOf("a");
    expect(bar.getAttribute("role")).toBe("toolbar");
    expect(bar.getAttribute("aria-label")).toBe("Note 1 actions");
    expect(bar.getAttribute("aria-orientation")).toBe("horizontal");
    expect(screen.getByRole("toolbar", { name: "Note 1 actions" })).toBe(bar);
    expect(screen.getByRole("toolbar", { name: "Note 2 actions" })).toBe(toolbarOf("b"));

    const btns = buttonsOf("a");
    expect(btns.map((b) => b.dataset.action)).toEqual(["tuck", "zoom", "menu", "close"]);
    expect(btns.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it("supports translating the toolbar label through messages.pane.actions", () => {
    render(<JaliRoot jali={make(two(), { actionsLabel: (title) => `Actions pour ${title}` })} />);
    expect(screen.getByRole("toolbar", { name: "Actions pour Note 1" })).toBe(toolbarOf("a"));
  });

  it("moves focus and roving tabIndex with ArrowRight, ArrowLeft, Home and End, wrapping both ways", () => {
    render(<JaliRoot jali={make(two())} />);
    const [tuck, zoom, menu, close] = buttonsOf("a") as [
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
    ];
    act(() => tuck.focus());
    expect(stopsOf("a")).toEqual(["tuck"]);

    press("ArrowRight");
    expect(document.activeElement).toBe(zoom);
    expect(stopsOf("a")).toEqual(["zoom"]);

    press("ArrowRight");
    expect(document.activeElement).toBe(menu);
    expect(stopsOf("a")).toEqual(["menu"]);

    press("ArrowRight");
    expect(document.activeElement).toBe(close);
    expect(stopsOf("a")).toEqual(["close"]);

    // Wraps from last back to first.
    press("ArrowRight");
    expect(document.activeElement).toBe(tuck);
    expect(stopsOf("a")).toEqual(["tuck"]);

    // Wraps from first back to last.
    press("ArrowLeft");
    expect(document.activeElement).toBe(close);
    expect(stopsOf("a")).toEqual(["close"]);

    press("Home");
    expect(document.activeElement).toBe(tuck);
    expect(stopsOf("a")).toEqual(["tuck"]);

    press("End");
    expect(document.activeElement).toBe(close);
    expect(stopsOf("a")).toEqual(["close"]);
  });

  it("reverses ArrowLeft and ArrowRight in RTL reading order", () => {
    render(<JaliRoot jali={make(two(), { dir: "rtl" })} />);
    const [tuck, zoom, , close] = buttonsOf("a") as [
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
    ];
    act(() => tuck.focus());

    press("ArrowLeft");
    expect(document.activeElement).toBe(zoom);
    expect(stopsOf("a")).toEqual(["zoom"]);

    press("ArrowRight");
    expect(document.activeElement).toBe(tuck);

    press("ArrowRight");
    expect(document.activeElement).toBe(close);
    expect(stopsOf("a")).toEqual(["close"]);
  });

  it("leaves modified arrow keys alone for the keymap", () => {
    render(<JaliRoot jali={make(two())} />);
    const [tuck] = buttonsOf("a") as [HTMLButtonElement];
    act(() => tuck.focus());
    for (const mod of ["altKey", "shiftKey", "metaKey", "ctrlKey"])
      expect(press("ArrowRight", { [mod]: true })).toBe(true);
    expect(document.activeElement).toBe(tuck);
    expect(stopsOf("a")).toEqual(["tuck"]);
  });

  it("keeps aria-disabled buttons (disabled Tuck) reachable via arrow keys", () => {
    const jali = make(
      row(
        pane(note({ id: 1 }), { id: "n1" }),
        pane(note({ id: 2 }), { id: "n2" }),
        pane(note({ id: 3 }), { id: "n3" }),
      ),
    );
    render(<JaliRoot jali={jali} />);
    // Tucking n1 into n2 makes n2 hold a tucked tab, so n2's own tuck button becomes aria-disabled.
    act(() => void jali.actions.tuck("n1"));
    const disabled = document.querySelector<HTMLButtonElement>(
      '.jali-act-tuck[aria-disabled="true"]',
    )!;
    expect(disabled).not.toBeNull();
    const owner = disabled.closest<HTMLElement>("section[data-pane]")!.dataset.pane!;
    const btns = buttonsOf(owner);
    const zoom = btns.find((b) => b.dataset.action === "zoom")!;

    act(() => zoom.focus());
    expect(stopsOf(owner)).toEqual(["zoom"]);

    press("ArrowLeft");
    expect(document.activeElement).toBe(disabled);
    expect(disabled.getAttribute("aria-disabled")).toBe("true");
    expect(disabled.disabled).toBe(false);
    expect(stopsOf(owner)).toEqual(["tuck"]);

    press("ArrowRight");
    expect(document.activeElement).toBe(zoom);
    expect(stopsOf(owner)).toEqual(["zoom"]);
  });

  it("remembers the last focused button on re-entry and restores focus after closing the menu", () => {
    render(<JaliRoot jali={make(two())} />);
    const [tuck, , menu] = buttonsOf("a") as [
      HTMLButtonElement,
      HTMLButtonElement,
      HTMLButtonElement,
    ];
    act(() => tuck.focus());
    press("ArrowRight");
    press("ArrowRight");
    expect(document.activeElement).toBe(menu);
    expect(stopsOf("a")).toEqual(["menu"]);

    // Leave the toolbar into the pane body: menu stays the single Tab stop.
    const bodyBtn = screen.getByRole("button", { name: "Body 1" });
    act(() => bodyBtn.focus());
    expect(document.activeElement).toBe(bodyBtn);
    expect(stopsOf("a")).toEqual(["menu"]);

    // Open the pane menu from ⋯ and press Escape: focus and Tab stop stay on ⋯.
    act(() => menu.focus());
    fireEvent.click(menu);
    const popup = screen.getByRole("menu");
    fireEvent.keyDown(popup, { key: "Escape" });
    expect(document.activeElement).toBe(menu);
    expect(stopsOf("a")).toEqual(["menu"]);
  });

  it("falls back to the first rendered button when a narrow header hides the active button", () => {
    render(<JaliRoot jali={make(two())} />);
    const zoom = buttonsOf("a").find((b) => b.dataset.action === "zoom")!;
    act(() => zoom.focus());
    expect(stopsOf("a")).toEqual(["zoom"]);

    // Narrow header moves tuck and zoom into ⋯, leaving ["menu", "close"].
    room = { header: 200, title: 20, wants: 120 };
    resize();
    expect(buttonsOf("a").map((b) => b.dataset.action)).toEqual(["menu", "close"]);
    expect(stopsOf("a")).toEqual(["menu"]);
    expect(buttonsOf("a").map((b) => b.tabIndex)).toEqual([0, -1]);

    // If the active button IS still rendered when narrow ("close"), it stays the Tab stop.
    const close = buttonsOf("a").find((b) => b.dataset.action === "close")!;
    act(() => close.focus());
    expect(stopsOf("a")).toEqual(["close"]);
    room = { header: 600, title: 200, wants: 120 };
    resize();
    expect(buttonsOf("a").map((b) => b.dataset.action)).toEqual(["tuck", "zoom", "menu", "close"]);
    expect(stopsOf("a")).toEqual(["close"]);
  });

  it("falls back to the first rendered button when chrome changes remove the active button", () => {
    const jali = make(pane(note({ id: 1 }), { id: "solo" }));
    render(<JaliRoot jali={jali} />);
    // Lone pane renders Full screen in place of Maximise/Tuck.
    const full = buttonsOf("solo").find((b) => b.dataset.action === "fullscreen")!;
    expect(full).toBeTruthy();
    act(() => full.focus());
    expect(stopsOf("solo")).toEqual(["fullscreen"]);

    // Opening a second pane switches to tiled chrome, removing the Full screen button.
    act(() => void jali.actions.openBeside("solo", note({ id: 2 })));
    const actions = buttonsOf("solo").map((b) => b.dataset.action);
    expect(actions).not.toContain("fullscreen");
    expect(stopsOf("solo")).toEqual([actions[0]]);
    expect(buttonsOf("solo").filter((b) => b.tabIndex === 0)).toHaveLength(1);
  });

  it("reduces header action Tab stops across a 9-pane workspace to 1 per pane (9 instead of 45)", () => {
    Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
    const prevPip = (window as unknown as Record<string, unknown>).documentPictureInPicture;
    (window as unknown as Record<string, unknown>).documentPictureInPicture = {
      window: null,
      requestWindow: async () => window,
    };
    try {
      const grid = row(
        ...[0, 1, 2].map((c) =>
          column(
            pane(note({ id: c * 3 + 1 }), { id: `p${c * 3 + 1}` }),
            pane(note({ id: c * 3 + 2 }), { id: `p${c * 3 + 2}` }),
            pane(note({ id: c * 3 + 3 }), { id: `p${c * 3 + 3}` }),
          ),
        ),
      );
      render(<JaliRoot jali={make(grid, { pop: true, paneCap: 9 })} />);
      const toolbars = [...document.querySelectorAll<HTMLElement>(".jali-pane-actions")];
      const allButtons = [...document.querySelectorAll<HTMLButtonElement>(".jali-pane-action")];
      const tabStops = allButtons.filter((b) => b.tabIndex === 0);
      expect(toolbars).toHaveLength(9);
      expect(allButtons).toHaveLength(45);
      expect(tabStops).toHaveLength(9);
      for (const bar of toolbars) {
        const stops = [...bar.querySelectorAll<HTMLButtonElement>(".jali-pane-action")].filter(
          (b) => b.tabIndex === 0,
        );
        expect(stops).toHaveLength(1);
      }
    } finally {
      (window as unknown as Record<string, unknown>).documentPictureInPicture = prevPip;
      Reflect.deleteProperty(window, "isSecureContext");
    }
  });
});
