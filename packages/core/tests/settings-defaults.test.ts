/** `createJali({ settings })`: what a first visit starts with. Saved settings win, and nothing is saved until the
 *  person changes something. */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, type StoragePort } from "@jali/core";

let errors: ReturnType<typeof vi.spyOn>;
afterEach(() => errors?.mockRestore());

const note = { kind: "note", title: "Note" };
const make = (storage: StoragePort, settings?: Parameters<typeof createJali>[0]["settings"]) =>
  createJali({
    panes: [note],
    layout: { kind: "note", params: {} },
    storage,
    moveFocus: false,
    ...(settings ? { settings } : {}),
  });

describe("default settings", () => {
  it("a first visit starts with the app's settings over Jali's", () => {
    const jali = make(memoryStorage(), { theme: "dark", paneCap: 4 });
    expect(jali.get().settings).toMatchObject({ theme: "dark", paneCap: 4, centreDrop: "swap" });
  });

  it("are not saved: a visit after the app changes its defaults gets the new ones", () => {
    const storage = memoryStorage();
    make(storage, { theme: "dark" });
    expect(storage.get("settings")).toBeNull();
    expect(make(storage, { theme: "light" }).get().settings.theme).toBe("light");
  });

  it("saved settings win, key by key", () => {
    const storage = memoryStorage();
    storage.set("settings", JSON.stringify({ theme: "light" }));
    const jali = make(storage, { theme: "dark", paneCap: 4 });
    expect(jali.get().settings).toMatchObject({ theme: "light", paneCap: 4 });
  });

  it("what the person changes is saved and wins next time", () => {
    const storage = memoryStorage();
    const jali = make(storage, { theme: "dark" });
    const stop = jali.start();
    jali.actions.changeSettings({ theme: "light" });
    stop();
    expect(make(storage, { theme: "dark" }).get().settings.theme).toBe("light");
  });

  it("without them, Jali's defaults as before", () => {
    expect(make(memoryStorage()).get().settings).toEqual({
      centreDrop: "swap",
      paneCap: 8,
      theme: "system",
      boundary: "tint",
    });
  });

  it("reports invalid createJali({ settings }) values in development (J014) and falls back per field (#203)", () => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const jali = make(memoryStorage(), {
      paneCap: 200,
      theme: "sepia" as never,
      centreDrop: "merge" as never,
      boundary: "border" as never,
    });
    expect(jali.get().settings).toEqual({
      centreDrop: "swap",
      paneCap: 8,
      theme: "system",
      boundary: "tint",
    });
    const messages: string[] = errors.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(messages).toHaveLength(4);
    expect(
      messages.some((m) =>
        /J014:.*settings\.paneCap is a whole number from 1 to 64, not 200; using 8/.test(m),
      ),
    ).toBe(true);
    expect(
      messages.some((m) =>
        /J014:.*settings\.theme is "system", "light" or "dark", not "sepia"; using "system"/.test(
          m,
        ),
      ),
    ).toBe(true);
    expect(
      messages.some((m) =>
        /J014:.*settings\.centreDrop is "swap" or "tab", not "merge"; using "swap"/.test(m),
      ),
    ).toBe(true);
    expect(
      messages.some((m) =>
        /J014:.*settings\.boundary is "tint" or "none", not "border"; using "tint"/.test(m),
      ),
    ).toBe(true);
  });

  it("can report bigint and circular settings without throwing", () => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const jali = make(memoryStorage(), { paneCap: 8n as never, theme: circular as never });
    expect(jali.get().settings).toMatchObject({ paneCap: 8, theme: "system" });
    expect(errors).toHaveBeenCalledTimes(2);
  });

  it.each([0, -1, 1.5, NaN, Infinity])("reports invalid paneCap %s in development", (paneCap) => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const jali = make(memoryStorage(), { paneCap, theme: "dark" });
    expect(jali.get().settings).toMatchObject({ paneCap: 8, theme: "dark" });
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]?.[0])).toContain(`not ${String(paneCap)}; using 8`);
  });

  it("stays silent for valid app settings and for invalid stored settings", () => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const storage = memoryStorage();
    storage.set(
      "settings",
      JSON.stringify({ paneCap: 200, theme: "sepia", centreDrop: "bad", boundary: "bad" }),
    );
    const jali = make(storage, { paneCap: 64, theme: "dark" });
    expect(jali.get().settings).toMatchObject({ paneCap: 64, theme: "dark" });
    expect(errors).not.toHaveBeenCalled();
  });
});
