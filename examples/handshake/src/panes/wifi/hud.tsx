/**
 * The tuner's HUD: a stable id for its SVG gradients, and the tag that floats beside a hovered network. The tag is
 * hidden from assistive technology: the readout under the tuner says the same thing in text.
 */
import { useId, type CSSProperties, type ReactNode } from "react";

/** An id usable inside `url(#…)`: React's own ids carry colons, which a CSS url() does not take unescaped. */
export function useSvgId(prefix: string): string {
  return `${prefix}${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/**
 * A floating readout over a visual, for the thing at (x, y) inside its box of width `width`: above the point, or
 * below it when there is no room above, kept inside the box sideways. `dock` instead pins it in the top corner on
 * the far side from x, so it never covers what it describes (for visuals whose things stand tall).
 */
export function HudTip({
  x,
  y,
  width,
  below = false,
  dock = false,
  tone,
  children,
}: {
  x: number;
  y: number;
  width: number;
  below?: boolean;
  dock?: boolean;
  tone?: "accent" | "signal" | "flag";
  children: ReactNode;
}) {
  const half = Math.min(130, width / 2 - 4);
  const left = Math.max(half + 2, Math.min(width - half - 2, x));
  const style: CSSProperties = dock
    ? {
        top: y,
        maxWidth: half * 2,
        ...(x > width / 2 ? { left: 8 } : { right: 8 }),
      }
    : {
        left,
        top: y,
        maxWidth: half * 2,
        transform: `translate(-50%, ${below ? "10px" : "calc(-100% - 10px)"})`,
      };
  return (
    <div className="scan-tip" style={style} data-tone={tone} aria-hidden>
      {children}
    </div>
  );
}

/** A row of the tip: a muted key and its value. */
export function TipRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="scan-tip-row">
      <span className="scan-tip-k">{k}</span>
      <span className="scan-tip-v">{children}</span>
    </div>
  );
}
