/**
 * Whether the component reading is in a pane that is out of sight, for every read below it. A pane gives it once
 * (`<Paused value={paused}>`); anything outside every pane (an app's header, its queue) reads false. It exists because
 * `usePane()` throws outside a pane, so a hook shared by panes and chrome can't ask its pane directly (FINDINGS #8).
 *
 * It depends on nothing of Loan review's, so it can move as it is to the shared data layer
 * (examples/shared/src/data/react.tsx), where `useRows` and `useRecord` would read it as their default and the
 * examples would stop passing `paused` to every read.
 */
import { createContext, useContext } from "react";

const PausedContext = createContext(false);

/** Gives the reads below it whether their pane is out of sight. */
export const Paused = PausedContext.Provider;

/** Whether this component's reads are paused: its pane is out of sight. */
export const usePaused = () => useContext(PausedContext);
