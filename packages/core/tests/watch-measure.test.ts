// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryStorage, row } from "@jali/core";
import { storeOf, watchMeasure } from "@jali/core/adapter";

const note = { kind: "note", title: "Note" };

const make = () =>
  createJali({
    panes: [note],
    layout: row({ kind: "note", params: { id: 1 } }, { kind: "note", params: { id: 2 } }),
    storage: memoryStorage(),
    moveFocus: false,
  });

function hostWithSize(size: { w: number; h: number }) {
  const el = document.createElement("div");
  Object.defineProperty(el, "clientWidth", { configurable: true, get: () => size.w });
  Object.defineProperty(el, "clientHeight", { configurable: true, get: () => size.h });
  document.body.append(el);
  return el;
}

describe("watchMeasure (#213)", () => {
  const origRO = globalThis.ResizeObserver;
  const origRAF = globalThis.requestAnimationFrame;
  const origCAF = globalThis.cancelAnimationFrame;

  let callbacks: ((entries: ResizeObserverEntry[]) => void)[] = [];
  let frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 1;

  const flushFrames = () => {
    const batch = [...frames.entries()];
    frames.clear();
    for (const [, cb] of batch) cb(performance.now());
  };

  beforeEach(() => {
    callbacks = [];
    frames = new Map();
    nextFrame = 1;
    globalThis.ResizeObserver = class {
      cb: (entries: ResizeObserverEntry[]) => void;
      constructor(cb: (entries: ResizeObserverEntry[]) => void) {
        this.cb = cb;
      }
      observe() {
        callbacks.push(this.cb);
      }
      unobserve() {}
      disconnect() {
        callbacks = callbacks.filter((c) => c !== this.cb);
      }
    } as unknown as typeof ResizeObserver;
    globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
      const id = nextFrame++;
      frames.set(id, cb);
      return id;
    };
    globalThis.cancelAnimationFrame = (id: number) => {
      frames.delete(id);
    };
  });

  afterEach(() => {
    globalThis.ResizeObserver = origRO;
    globalThis.requestAnimationFrame = origRAF;
    globalThis.cancelAnimationFrame = origCAF;
    document.body.innerHTML = "";
  });

  it("defers ResizeObserver-driven measures to requestAnimationFrame so commits never run inside observer delivery", () => {
    const jali = make();
    const store = storeOf(jali);
    const size = { w: 1200, h: 800 };
    const el = hostWithSize(size);
    const stop = watchMeasure(store, el);
    const spy = vi.spyOn(store, "measure");

    size.w = 900;
    size.h = 600;
    const entry = {
      target: el,
      borderBoxSize: [{ inlineSize: 900, blockSize: 600 }],
    } as unknown as ResizeObserverEntry;
    callbacks.forEach((cb) => cb([entry]));

    // Must not synchronously commit inside the ResizeObserver callback.
    expect(spy).not.toHaveBeenCalled();
    expect(frames.size).toBe(1);

    // Coalesces multiple notifications within the same frame.
    size.w = 840;
    callbacks.forEach((cb) =>
      cb([
        {
          target: el,
          borderBoxSize: [{ inlineSize: 840, blockSize: 600 }],
        } as unknown as ResizeObserverEntry,
      ]),
    );
    expect(frames.size).toBe(1);

    flushFrames();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(store.get().area).toEqual({
      width: 840 - store.env.spacing.inset * 2,
      height: 600 - store.env.spacing.inset * 2,
    });

    stop();
  });

  it("measures window.resize immediately and skips the trailing same-size ResizeObserver echo", () => {
    const jali = make();
    const store = storeOf(jali);
    const size = { w: 1200, h: 800 };
    const el = hostWithSize(size);
    const stop = watchMeasure(store, el);
    const spy = vi.spyOn(store, "measure");

    size.w = 1000;
    size.h = 700;
    window.dispatchEvent(new Event("resize"));
    expect(spy).toHaveBeenCalledTimes(1);

    // Trailing ResizeObserver delivery for the same dimensions schedules no extra frame or measure.
    callbacks.forEach((cb) =>
      cb([
        {
          target: el,
          borderBoxSize: [{ inlineSize: 1000, blockSize: 700 }],
        } as unknown as ResizeObserverEntry,
      ]),
    );
    expect(frames.size).toBe(0);
    expect(spy).toHaveBeenCalledTimes(1);

    stop();
  });

  it("remeasures a bordered host even when its outer dimensions stay the same", () => {
    const store = storeOf(make());
    const size = { w: 1000, h: 800 };
    const el = hostWithSize(size);
    const stop = watchMeasure(store, el);
    size.w -= 2;
    size.h -= 2;
    const entry = {
      target: el,
      borderBoxSize: [{ inlineSize: 1000, blockSize: 800 }],
    } as unknown as ResizeObserverEntry;
    callbacks.forEach((cb) => cb([entry]));
    flushFrames();
    expect(store.get().area).toEqual({
      width: 998 - store.env.spacing.inset * 2,
      height: 798 - store.env.spacing.inset * 2,
    });
    stop();
  });

  it("cancels any pending ResizeObserver frame on cleanup", () => {
    const jali = make();
    const store = storeOf(jali);
    const size = { w: 1200, h: 800 };
    const el = hostWithSize(size);
    const stop = watchMeasure(store, el);
    const spy = vi.spyOn(store, "measure");

    size.w = 700;
    callbacks.forEach((cb) =>
      cb([
        {
          target: el,
          borderBoxSize: [{ inlineSize: 700, blockSize: 800 }],
        } as unknown as ResizeObserverEntry,
      ]),
    );
    expect(frames.size).toBe(1);

    stop();
    expect(frames.size).toBe(0);
    flushFrames();
    expect(spy).not.toHaveBeenCalled();
  });
});
