/** The line that heads a packet pane, and where a capture came from. */
import type { ReactNode } from "react";
import type { Capture, Packet } from "#src/packets/types.ts";
import { MadeUp } from "#src/ui/atoms/badges.tsx";

/** "Generated capture" for the bundled ones; the file name for yours. */
export function Provenance({ capture }: { capture: Capture }) {
  return capture.madeUp ? (
    <MadeUp>Generated capture</MadeUp>
  ) : (
    <span className="pk-file">Your file · {capture.fileName}</span>
  );
}

/**
 * The line over a packet pane: its number and protocol, a detail, and any badges. Where the capture came from is
 * said once, by the dissection (`source`), not again by every pane beside it.
 */
export function PacketHead({
  capture,
  p,
  detail,
  className = "pk-packet-head",
  source = false,
  children,
}: {
  capture: Capture;
  p: Packet;
  detail: ReactNode;
  className?: string;
  source?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={className}>
      <p className="pk-packet-title">
        <span className="pk-mono">#{p.n}</span> <b>{p.protocol}</b>{" "}
        <span className="pk-muted">{detail}</span>
      </p>
      {source ? <Provenance capture={capture} /> : null}
      {children}
    </div>
  );
}
