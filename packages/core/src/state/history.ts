/**
 * The address's history: one decision per batch and one per gesture, written once, from the state it ends with. Of the
 * modes asked for meanwhile, the one that does more wins (push > replace > debounce > none).
 */
import type { UrlSync } from "../url/sync";
import type { HistoryMode } from "./commit/outcome";
import type { UrlState, UrlWriter } from "./types";

const RANK: Record<HistoryMode, number> = { none: 0, debounce: 1, replace: 2, push: 3 };
/** Of two history modes, the one that does more: push > replace > debounce > none. */
const stronger = (a: HistoryMode, b: HistoryMode) => (RANK[b] > RANK[a] ? b : a);

/** A writer of the host's own may run an action as it writes, which asks for a write of its own, written before the
 *  batch ends: a few rounds at most, so writers that keep asking can't go on for ever. */
const ROUNDS = 8;

/** What the history reads of the store. */
interface HistoryIO {
  url: UrlWriter | undefined;
  /** The `urlSync()` feature's address, which holds a write while a gesture lasts. */
  sync: UrlSync | undefined;
  /** The state's, as a link carries it, read when the writer writes. */
  state(): UrlState;
  inBatch(): boolean;
  gesturing(): boolean;
  /** `destroy()` started: nothing more is written. */
  ended(): boolean;
}

export function createHistory(io: HistoryIO) {
  const { url, sync } = io;
  /** What the batch running, and the gestures in progress, asked of the address. */
  let batchMode: HistoryMode = "none",
    gestureMode: HistoryMode = "none";
  const submit = (mode: HistoryMode) => {
    if (mode === "none" || !url || io.ended()) return;
    // Nothing while a gesture (a drag, edge scrolling) holds the instance: it would be a write per frame.
    if (io.gesturing()) gestureMode = stronger(gestureMode, mode);
    else url.write(io.state, mode);
  };
  return {
    /** A write asked for: inside a batch, kept for its end, so an action's parts, its refit and one pane at a time
     *  make one decision. */
    asked(mode: HistoryMode) {
      if (io.inBatch()) batchMode = stronger(batchMode, mode);
      else submit(mode);
    },
    batchEnded() {
      for (let round = 0; batchMode !== "none" && round < ROUNDS; round++) {
        const mode = batchMode;
        batchMode = "none";
        submit(mode);
      }
    },
    /** The first gesture began: a write the writer had waiting is held with it. */
    gestureStarted() {
      sync?.hold(true);
    },
    /** The last gesture ended: the address is written once, with the strongest mode asked for while it lasted. A
     *  write held since the first began becomes a replace of the final state. */
    gestureEnded() {
      const mode = sync?.hold(false) ? stronger(gestureMode, "replace") : gestureMode;
      gestureMode = "none";
      submit(mode);
    },
  };
}
