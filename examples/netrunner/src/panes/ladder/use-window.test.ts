/** The ladder's window over a long conversation: where it starts as the packet in view moves, and what it holds. */
import type { Arrow, LadderModel } from "#src/packets/ladder.ts";
import { WINDOW, windowOf, windowStart } from "./use-window";

const arrows = (count: number): Arrow[] =>
  Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    out: i % 2 === 0,
    t: i / 1000,
    label: `#${i + 1}`,
    encrypted: false,
    flagged: false,
  }));

describe("windowStart", () => {
  const long = arrows(1000);

  it("stays where it is while the packet in view is in it, or is not in the conversation", () => {
    expect(windowStart(long, 0, 1)).toBe(0);
    expect(windowStart(long, 0, WINDOW)).toBe(0);
    expect(windowStart(long, 480, 600)).toBe(480);
    expect(windowStart(long, 480, undefined)).toBe(480);
    expect(windowStart(long, 480, 5000)).toBe(480);
  });

  it("moves to a packet outside it, with a quarter of a window above it", () => {
    expect(windowStart(long, 0, 501)).toBe(500 - WINDOW / 4);
    expect(windowStart(long, 480, 11)).toBe(0);
  });

  it("never runs past the conversation's end", () => {
    expect(windowStart(long, 0, 1000)).toBe(1000 - WINDOW);
  });

  it("never moves on a conversation that fits in one window", () => {
    expect(windowStart(arrows(30), 0, 30)).toBe(0);
  });
});

describe("windowOf", () => {
  const model = {
    arrows: arrows(600),
    chapters: [
      { from: 0, to: 2, title: "Handshake", what: "" },
      { from: 3, to: 599, title: "Transfer", what: "" },
    ],
    phases: [],
    rttFrom: "handshake",
  } as unknown as LadderModel;

  it("holds the window's packets, its chapters cut to it and numbered as in the whole", () => {
    const view = windowOf(model, 300);
    expect(view.arrows.map((a) => a.n)).toEqual(model.arrows.slice(300, 540).map((a) => a.n));
    expect(view).toMatchObject({ start: 300, end: 540, numbers: [1] });
    expect(view.chapters).toEqual([
      { from: 0, to: WINDOW - 1, title: "Transfer, continued", what: "" },
    ]);
  });

  it("is the whole conversation when it fits", () => {
    const short = { ...model, arrows: arrows(10) };
    expect(windowOf(short, 0)).toMatchObject({ start: 0, end: 10, numbers: [0, 1] });
  });
});
