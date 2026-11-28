/**
 * One gate for what a pane reads: while a read loads or fails, the pane says so (`PaneGate`, with Retry); once they
 * are in, the view renders with `value`, or says what is gone when `value` isn't there (a record deleted, a table
 * renamed). Loan review's views gate the same way (views/parts/gate.tsx) and can take this one.
 */
import type { ReactNode } from "react";
import type { Gateable } from "../lib/gate";
import { PaneGate } from "./PaneGate";

export function Loaded<T>({
  queries,
  value,
  gone,
  onRetry,
  children,
}: {
  queries: Gateable[];
  /** What the view needs once the reads are in: null or undefined when it isn't there. */
  value: T | null | undefined;
  /** What isn't there, when `value` isn't ("Table \"launches\"", "launch 1957 ALP"). */
  gone?: string | undefined;
  onRetry?: (() => void) | undefined;
  /** The view, given the value. */
  children: (value: T) => ReactNode;
}) {
  return value === null || value === undefined ? (
    <PaneGate queries={queries} gone={gone} onRetry={onRetry} />
  ) : (
    <PaneGate queries={queries} onRetry={onRetry}>
      {children(value)}
    </PaneGate>
  );
}
