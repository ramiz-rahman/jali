/**
 * The kinds that code looks for by name: the workspace's moves, and the watchlist's selection. Named apart from the
 * panes, so a move needn't import a pane (actions → blotter → quote → actions would be a cycle). The other kinds are
 * only ever made by their pane's own function.
 */
export const BLOTTER = "blotter";
export const NEWS = "news";
export const QUOTE = "quote";
export const WATCHLIST = "watchlist";
