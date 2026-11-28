/** What a run couldn't do, said once per cause: the connection's run and the M-Lab comparison. */
import { byCause, type Failure } from "#src/live/http.ts";

/** A line per cause: what failed, then why and what to do. */
export function Causes({ failures }: { failures: readonly Failure[] }) {
  return byCause(failures).map(({ why, what }) => (
    <p key={why}>
      <strong>{what}</strong>: {why}
    </p>
  ));
}
