/** The status line's stats setting, kept on this device (stats-pref.tsx), and the store reader it sits beside. */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { orNull, text } from "../store";

const KEY = "jali-examples:show-stats";
const load = async () => (await import("./stats-pref")).showStats;

afterEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe("the stats setting", () => {
  it("is off when nothing is kept", async () => {
    expect((await load()).get()).toBe(false);
  });

  it("reads a choice kept before versions were (the text true)", async () => {
    localStorage.setItem(KEY, "true");
    expect((await load()).get()).toBe(true);
  });

  it("keeps a change with its version, and reads it back", async () => {
    (await load()).set(true);
    expect(JSON.parse(localStorage.getItem(KEY) ?? "")).toEqual({ v: 1, data: true });
    vi.resetModules();
    expect((await load()).get()).toBe(true);
  });

  it("falls back on what it can't read", async () => {
    localStorage.setItem(KEY, '"yes"');
    expect((await load()).get()).toBe(false);
  });
});

describe("orNull", () => {
  it("reads null as null, and anything else as its reader does", () => {
    const read = orNull(text);
    expect(read(null)).toBeNull();
    expect(read("a")).toBe("a");
    expect(read(3)).toBeUndefined();
  });
});
