/**
 * Docks from the keyboard (#100): the shared-edge tab strip's roving arrows (DECISIONS 8 Dec 2026: "roving arrows"),
 * and Escape on a phone sheet, which belongs to the content first.
 */
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryStorage, pane, row } from "@jali/core";
import { storeOf } from "@jali/core/adapter";
import { JaliRoot, JaliView, definePane } from "../src";
import { dock, docks } from "../src/docks/feature";

afterEach(cleanup);

const nextFrame = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

const work = definePane("work", {
  params: { id: Number },
  title: ({ id }) => `Work ${id}`,
  width: { min: 300, comfortable: 420 },
  Component: ({ params }) => <div>Work {params.id}</div>,
});

/** A dock whose search field clears itself on Escape and says so with preventDefault, as a combobox would. */
const assistant = definePane("assistant", {
  params: {},
  title: () => "Assistant",
  width: { min: 240, comfortable: 320 },
  height: { min: 160, comfortable: 220 },
  Component: () => {
    const [q, setQ] = useState("draft");
    return (
      <input
        aria-label="Ask"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && q) {
            e.preventDefault();
            setQ("");
          }
        }}
      />
    );
  },
});

const inspector = definePane("inspector", {
  params: {},
  title: () => "Inspector",
  width: { min: 220, comfortable: 280 },
  Component: () => <div>Inspector body</div>,
});

function renderWorkspace(
  size = { width: 1200, height: 800 },
  layout = row(pane(work({ id: 1 }), { id: "w1" })),
) {
  const jali = createJali({
    panes: [work, assistant, inspector],
    layout,
    features: [
      docks([
        dock("assistant", assistant({}), { at: "right", places: ["right", "bottom", "float"] }),
        dock("inspector", inspector({}), { at: "right", places: ["right", "bottom", "float"] }),
      ]),
    ],
    storage: memoryStorage(),
    size,
  });
  const view = render(
    <JaliRoot jali={jali}>
      <JaliView />
    </JaliRoot>,
  );
  act(() => storeOf(jali).set({ area: size }));
  return { jali, ...view };
}

describe("docks from the keyboard", () => {
  it("keeps focus on the shared-edge tab strip as the arrows move the selection", async () => {
    const { jali } = renderWorkspace();
    act(() => {
      jali.docks.open("assistant");
      jali.docks.open("inspector");
    });
    await nextFrame();
    const selected = () => screen.getAllByRole("tab").find((t) => t.ariaSelected === "true")!;
    selected().focus();
    expect(document.activeElement?.textContent).toBe("Inspector");

    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    await nextFrame();
    expect(selected().textContent).toBe("Assistant");
    // APG tabs: focus follows the selection, so a second arrow press reaches the strip again.
    expect(document.activeElement).toBe(selected());
    expect(document.activeElement?.textContent).toBe("Assistant");

    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    await nextFrame();
    expect(selected().textContent).toBe("Inspector");
    expect(document.activeElement).toBe(selected());
  });

  it("leaves a phone sheet open when the content handled Escape itself", async () => {
    const { jali } = renderWorkspace();
    act(() => void jali.docks.open("assistant"));
    act(() => storeOf(jali).set({ area: { width: 390, height: 760 } }));
    const field = screen.getByRole("textbox", { name: "Ask" });
    field.focus();
    fireEvent.keyDown(field, { key: "Escape" });
    // The field took that Escape (preventDefault): the sheet stays, and the field was cleared.
    expect(jali.docks.get("assistant")?.open).toBe(true);
    expect((field as HTMLInputElement).value).toBe("");
    // A second Escape, which nothing in the content claims, closes it.
    fireEvent.keyDown(field, { key: "Escape" });
    expect(jali.docks.get("assistant")?.open).toBe(false);
  });

  it("leaves a phone sheet open on the Escape that ends an IME composition", async () => {
    const { jali } = renderWorkspace();
    act(() => void jali.docks.open("assistant"));
    act(() => storeOf(jali).set({ area: { width: 390, height: 760 } }));
    const field = screen.getByRole("textbox", { name: "Ask" });
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.keyDown(field, { key: "Escape", isComposing: true, keyCode: 229 });
    expect(jali.docks.get("assistant")?.open).toBe(true);
  });
});

describe("closing a dock", () => {
  it("gives focus back to the pane the person was in before the dock took it", async () => {
    const { jali } = renderWorkspace(
      { width: 1600, height: 800 },
      row(pane(work({ id: 1 }), { id: "w1" }), pane(work({ id: 2 }), { id: "w2" })),
    );
    act(() => void jali.actions.focus("w2"));
    expect(jali.get().view.focused).toBe("w2");
    act(() => void jali.docks.open("assistant"));
    expect(jali.get().view.focused).toBe("assistant");
    // As a browser presses it: the press, focus on the button, then the click that removes it.
    const close = screen.getByRole("button", { name: "Close Assistant" });
    fireEvent.pointerDown(close, { button: 0 });
    close.focus();
    fireEvent.click(close);
    expect(jali.docks.get("assistant")?.open).toBe(false);
    expect(jali.get().view.focused).toBe("w2");
    await nextFrame();
    expect(document.activeElement?.closest("[data-pane]")?.getAttribute("data-pane")).toBe("w2");
  });
});
