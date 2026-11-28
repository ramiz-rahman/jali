/**
 * A designed view's gate: while its read loads or fails, the pane says so (shared's `Loaded`, with a retry) and
 * reports its activity; once the data is there, the view renders with it.
 */
import type { ReactNode } from "react";
import { useActivity } from "jali-layout/react";
import { Loaded as Gate } from "@jali-examples/shared/ui/molecules/Loaded";
import type { Read } from "../../data/hooks";

export function Loaded<T>({
  query,
  gone,
  children,
}: {
  query: Read<T | null>;
  /** What a record that isn't there is called ("Borrower 4"). */
  gone?: string | undefined;
  /** The view, given the data. */
  children: (data: T) => ReactNode;
}) {
  useActivity(query.isLoading ? "loading" : query.isError ? "error" : "idle");
  return (
    <Gate
      queries={[query]}
      value={query.data}
      gone={gone}
      onRetry={() => {
        void query.refetch();
      }}
    >
      {children}
    </Gate>
  );
}
