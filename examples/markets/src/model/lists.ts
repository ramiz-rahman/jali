/**
 * Watchlists: named lists of symbols. A watchlist pane shows one (`watchlist({ list: "rates" })`); the lists
 * themselves are the app's state, saved on this device, so "Add to watchlist" in one pane shows in every pane.
 */
import {
  arrayOf,
  createKeptStore,
  isRecord,
  useStore,
  type Kept,
  type Store,
} from "@jali-examples/shared/store";
import type { AssetClass, MarketData } from "../market/types";

export interface WatchList {
  id: string;
  name: string;
  symbols: string[];
  /** In list order, its rows sit under their sector's name (a list of shares). */
  bySector?: true;
}

/** The demo's starting picks, across the classes. */
const CORE = [
  "MX40",
  "MXTEC",
  "LMNA",
  "ORBD",
  "HLXS",
  "HRBK",
  "FNCH",
  "PTRX",
  "KSTR",
  "GOV10Y",
  "EURUSD",
  "USDJPY",
];

/** The lists there are. Their ids and names are fixed, so a pane's title can name one without the app's state; a
 *  list of a class holds the market's instruments of it, in the market's order. */
export const LISTS: readonly {
  id: string;
  name: string;
  classes?: AssetClass[];
  bySector?: true;
}[] = [
  { id: "core", name: "Core" },
  { id: "equities", name: "Equities", classes: ["equity"], bySector: true },
  { id: "rates", name: "Rates", classes: ["govt", "corp"] },
  { id: "fx", name: "FX", classes: ["fx"] },
  { id: "indices", name: "Indices", classes: ["index"] },
  // Real prices, from Kraken.
  { id: "crypto", name: "Crypto", classes: ["crypto"] },
];

/** A list's name from its id, for pane titles (which can't read app state). */
export const listName = (id: string) => LISTS.find((l) => l.id === id)?.name ?? id;

/** What the lists need of the market: its instruments. */
type Listed = Pick<MarketData, "instruments">;

/** Each list as it starts, from what `market` has. */
export function defaultLists(market: Listed): WatchList[] {
  const of = (c: AssetClass) =>
    market.instruments.filter((i) => i.assetClass === c).map((i) => i.symbol);
  return LISTS.map(({ classes, ...list }) => ({
    ...list,
    symbols: classes ? classes.flatMap(of) : [...CORE],
  }));
}

export type Lists = Store<readonly WatchList[]> & {
  add(listId: string, symbol: string): boolean;
  remove(listId: string, symbol: string): void;
};

/**
 * The lists as kept on this device (version 1; 0 is the same shape, from before versions). Each list is the default
 * list of its id with the kept symbols: a list we don't know is dropped, so a kept list never hides a new default; a
 * symbol `market` doesn't have is dropped, and a list whose symbols aren't a list keeps its default's.
 */
export function keptLists(market: Listed): Kept<readonly WatchList[]> {
  const fallback = defaultLists(market);
  const known = new Set(market.instruments.map((i) => i.symbol));
  return {
    key: "markets:lists",
    version: 1,
    fallback,
    parse(value, version) {
      if (version > 1) return undefined;
      const kept = arrayOf(value, (l) => (isRecord(l) ? l : undefined));
      if (!kept) return undefined;
      return fallback.map((d) => {
        const symbols = arrayOf(kept.find((l) => l.id === d.id)?.symbols, (s) =>
          typeof s === "string" && known.has(s) ? s : undefined,
        );
        return symbols ? { ...d, symbols: [...new Set(symbols)] } : d;
      });
    },
  };
}

export function createLists(market: Listed, persist = true): Lists {
  const store = createKeptStore(keptLists(market), persist);
  const change = (listId: string, fn: (symbols: string[]) => string[]) =>
    store.set((lists) =>
      lists.map((l) => (l.id === listId ? { ...l, symbols: fn(l.symbols) } : l)),
    );
  return {
    ...store,
    add(listId, symbol) {
      const list = store.get().find((l) => l.id === listId);
      if (!list || list.symbols.includes(symbol)) return false;
      change(listId, (s) => [...s, symbol]);
      return true;
    },
    remove: (listId, symbol) => change(listId, (s) => s.filter((x) => x !== symbol)),
  };
}

export const useList = (lists: Lists, id: string) =>
  useStore(lists, (all) => all.find((l) => l.id === id));
