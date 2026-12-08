import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import type { ColumnInfo, Row } from "../../../data/types";
import { Field } from "./Field";
import type { FieldEditor } from "./useFieldEditor";

afterEach(cleanup);

const column: ColumnInfo = {
  name: "mission",
  type: "text",
  nullable: true,
  primaryKey: false,
};

function Harness() {
  const [row, setRow] = useState<Row>({ mission: "PS-1" });
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const editor: FieldEditor = {
    editing,
    draft,
    setDraft,
    saveError: null,
    pending: false,
    failed: false,
    start(c, v) {
      setDraft(String(v ?? ""));
      setEditing(c.name);
    },
    cancel: () => setEditing(null),
    commit(c) {
      setRow((r) => ({ ...r, [c.name]: draft }));
      setEditing(null);
    },
  };
  return (
    <div>
      <Field
        c={column}
        row={row}
        editor={editor}
        open={false}
        toggle={() => {}}
        openBeside={() => ({ ok: true })}
      />
      <button type="button">Outside</button>
    </div>
  );
}

describe("Record Field inline editor (#108)", () => {
  it("returns focus to the field button when cancelled with Escape", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /Edit mission/ }));
    const input = screen.getByRole("textbox", { name: "mission" });
    input.focus();
    fireEvent.keyDown(input, { key: "Escape" });

    const btn = screen.getByRole("button", { name: /Edit mission/ });
    expect(document.activeElement).toBe(btn);
  });

  it("returns focus to the field button when committed with Enter", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /Edit mission/ }));
    const input = screen.getByRole("textbox", { name: "mission" });
    input.focus();
    fireEvent.change(input, { target: { value: "PS-2" } });
    fireEvent.keyDown(input, { key: "Enter" });

    const btn = screen.getByRole("button", { name: /Edit mission:\s*PS-2/ });
    expect(document.activeElement).toBe(btn);
  });

  it("does not steal focus back when blurred to another control", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /Edit mission/ }));
    const input = screen.getByRole("textbox", { name: "mission" });
    const outside = screen.getByRole("button", { name: "Outside" });
    act(() => {
      input.focus();
      outside.focus();
      fireEvent.blur(input, { relatedTarget: outside });
    });

    expect(document.activeElement).toBe(outside);
  });
});
