/** A list's J/K and arrow keys (useListKeys.ts). */
import type { KeyboardEvent } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useListKeys } from "./useListKeys";

const press = (key: string, mods: Partial<KeyboardEvent> = {}) =>
  ({
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    ...mods,
  }) as unknown as KeyboardEvent;

describe("a list's keys", () => {
  it("moves down with J or ↓ and up with K or ↑, within the list", () => {
    const move = vi.fn();
    expect(useListKeys(3, 1, move)(press("j"))).toBe(true);
    expect(move).toHaveBeenLastCalledWith(2);
    useListKeys(3, 2, move)(press("ArrowDown"));
    expect(move).toHaveBeenLastCalledWith(2);
    useListKeys(3, 1, move)(press("k"));
    expect(move).toHaveBeenLastCalledWith(0);
    useListKeys(3, 0, move)(press("ArrowUp"));
    expect(move).toHaveBeenLastCalledWith(0);
  });

  it("starts at the top from nowhere", () => {
    const move = vi.fn();
    useListKeys(3, -1, move)(press("k"));
    expect(move).toHaveBeenLastCalledWith(0);
    useListKeys(3, -1, move)(press("j"));
    expect(move).toHaveBeenLastCalledWith(0);
  });

  it("leaves other keys, chords and an empty list alone", () => {
    const move = vi.fn();
    expect(useListKeys(3, 1, move)(press("x"))).toBe(false);
    expect(useListKeys(3, 1, move)(press("j", { metaKey: true }))).toBe(false);
    expect(useListKeys(3, 1, move)(press("k", { ctrlKey: true }))).toBe(false);
    expect(useListKeys(3, 1, move)(press("j", { altKey: true }))).toBe(false);
    const empty = press("j");
    expect(useListKeys(0, -1, move)(empty)).toBe(true);
    expect(move).not.toHaveBeenCalled();
    expect(empty.preventDefault).toHaveBeenCalled();
  });
});
