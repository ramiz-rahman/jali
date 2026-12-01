/**
 * The news as the market's clock reaches it: a day's headlines are worked out when the day begins (news.ts), and each
 * comes out at its time. Yesterday's stay, so a reload just after midnight still has the evening's news.
 */
import type { Headline } from "../types";
import type { SimInstrument } from "./instruments";
import type { Model } from "./model";
import { newsOf, SECTION, type Dated } from "./news";

/** Headlines kept, newest first. */
const MAX_NEWS = 300;

export interface NewsFeed {
  /** Day `day` begins at `now`: its headlines and yesterday's, those out by `now` new. */
  setDay(day: number, now: number): void;
  /** The clock is at `now`: the headlines whose time has come are out, and new. */
  advance(now: number): void;
  /** The headlines out, newest first: about `symbol`, or all of them. */
  headlines(symbol?: string): Headline[];
  /** Whether a headline new since `settle` is about `symbol` (any, without one). */
  fresh(symbol?: string): boolean;
  /** Subscribers have been told: nothing is new. */
  settle(): void;
}

export function createNewsFeed(model: Model, instruments: readonly SimInstrument[]): NewsFeed {
  /** Headlines out so far (newest first), those still to come today (oldest first), and those new since settle. */
  let news: Headline[] = [];
  let upcoming: Headline[] = [];
  let fresh: Headline[] = [];

  return {
    setDay(day, now) {
      // Yesterday's news and today's, numbered by day and section (news.ts), so a headline keeps its id whether or not
      // its day is worked out with the market reports.
      const numbered = (items: Dated[], of: number): Headline[] =>
        items.map(({ time, draft, key }) => ({ id: of * 10 * SECTION + key, time, ...draft }));
      const items = [
        ...numbered(newsOf({ model, instruments }, day - 1, false), day - 1),
        ...numbered(newsOf({ model, instruments }, day, true), day),
      ];
      news = items
        .filter((h) => h.time <= now)
        .reverse()
        .slice(0, MAX_NEWS);
      upcoming = items.filter((h) => h.time > now);
      fresh = [...news];
    },
    advance(now) {
      while (upcoming.length && upcoming[0]!.time <= now) {
        const h = upcoming.shift()!;
        news.unshift(h);
        fresh.push(h);
      }
      if (news.length > MAX_NEWS) news.length = MAX_NEWS;
    },
    headlines: (symbol) => (symbol ? news.filter((h) => h.symbols.includes(symbol)) : [...news]),
    fresh: (symbol) => fresh.some((h) => !symbol || h.symbols.includes(symbol)),
    settle() {
      fresh = [];
    },
  };
}
