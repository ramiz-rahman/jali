import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { InlineField } from "./InlineField";

function Harness({ onDone }: { onDone(text: string | null): void }) {
  const [open, setOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div className="pane-body other-pane">
        <button type="button">Other pane button</button>
      </div>
      <div className="pane-body transcript">
        <button type="button" onClick={() => setOpen(true)}>
          Rename
        </button>
        <button type="button">Outside target</button>
        <div ref={listRef} role="listbox" tabIndex={0} aria-label="Lines">
          {open ? (
            <InlineField
              label="Speaker's name"
              value="Charles"
              returnFocus={listRef}
              onDone={(text) => {
                onDone(text);
                setOpen(false);
              }}
            />
          ) : (
            <span onClick={() => setOpen(true)}>Charles</span>
          )}
        </div>
      </div>
      {dialogOpen ? (
        <div role="dialog">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setDialogOpen(false);
            }}
          >
            Palette rename
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setDialogOpen(true)}>
          Open palette
        </button>
      )}
    </div>
  );
}

describe("InlineField focus restoration (#200)", () => {
  it.each(["Enter", "Escape"] as const)(
    "returns focus to the toolbar button that opened it on %s",
    (key) => {
      const onDone = vi.fn();
      render(<Harness onDone={onDone} />);
      const renameBtn = screen.getByRole("button", { name: "Rename" });
      renameBtn.focus();
      fireEvent.click(renameBtn);

      const input = screen.getByRole("textbox", { name: "Speaker's name" });
      expect(document.activeElement).toBe(input);
      fireEvent.change(input, { target: { value: "Charlie" } });
      fireEvent.keyDown(input, { key });

      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith(key === "Enter" ? "Charlie" : null);
      expect(document.activeElement).toBe(renameBtn);
    },
  );

  it.each(["Enter", "Escape"] as const)(
    "falls back to returnFocus (the listbox) on %s when opened from a closed dialog (⌘K)",
    (key) => {
      const onDone = vi.fn();
      render(<Harness onDone={onDone} />);
      fireEvent.click(screen.getByRole("button", { name: "Open palette" }));
      const paletteBtn = screen.getByRole("button", { name: "Palette rename" });
      paletteBtn.focus();
      fireEvent.click(paletteBtn);

      const input = screen.getByRole("textbox", { name: "Speaker's name" });
      expect(document.activeElement).toBe(input);
      fireEvent.keyDown(input, { key });

      expect(document.activeElement).toBe(screen.getByRole("listbox", { name: "Lines" }));
    },
  );

  it("falls back to returnFocus when opened by clicking a non-focusable speaker label", () => {
    const onDone = vi.fn();
    render(<Harness onDone={onDone} />);
    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.click(screen.getByText("Charles"));

    const input = screen.getByRole("textbox", { name: "Speaker's name" });
    fireEvent.keyDown(input, { key: "Escape" });

    expect(document.activeElement).toBe(screen.getByRole("listbox", { name: "Lines" }));
  });

  it("falls back to returnFocus when activeElement before opening was in another pane", () => {
    const onDone = vi.fn();
    render(<Harness onDone={onDone} />);
    const otherBtn = screen.getByRole("button", { name: "Other pane button" });
    otherBtn.focus();
    fireEvent.click(screen.getByText("Charles"));

    const input = screen.getByRole("textbox", { name: "Speaker's name" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(document.activeElement).toBe(screen.getByRole("listbox", { name: "Lines" }));
  });

  it("does not steal focus on blur when the user moves focus elsewhere", () => {
    const onDone = vi.fn();
    render(<Harness onDone={onDone} />);
    const renameBtn = screen.getByRole("button", { name: "Rename" });
    renameBtn.focus();
    fireEvent.click(renameBtn);

    const outsideBtn = screen.getByRole("button", { name: "Outside target" });
    act(() => {
      outsideBtn.focus();
    });

    expect(onDone).toHaveBeenCalledWith("Charles");
    expect(document.activeElement).toBe(outsideBtn);
  });
});
