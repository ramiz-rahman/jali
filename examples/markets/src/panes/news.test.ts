import { describe, expect, it } from "vite-plus/test";
import { emptyNews } from "./news";

describe("the news pane with no headlines", () => {
  it("says the market has none yet, not that an undefined instrument has none", () => {
    const empty = emptyNews(undefined, undefined);
    expect(empty.title).toBe("No market news yet");
    expect(`${empty.title} ${empty.text}`).not.toMatch(/undefined|Switch to all markets/);
  });

  it("names the instrument it has none about, and offers all markets", () => {
    expect(emptyNews("LMNA", undefined)).toEqual({
      title: "No news about LMNA today",
      text: "Switch to all markets to see the day's headlines.",
    });
  });

  it("says a coin has no news feed, and where its prices come from", () => {
    const empty = emptyNews("BTCUSD", "Kraken");
    expect(empty.title).toBe("No news feed for BTCUSD");
    expect(empty.text).toMatch(/from Kraken/);
  });
});
