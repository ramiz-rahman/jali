/** The strip at the top of a scan pane that says whose data it is, where it stays, and how to forget it. */
import type { ReactNode } from "react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { formatInfo } from "#src/scans/detect.ts";
import { scanStore, type LoadedScan } from "#src/scans/store.ts";
import { MadeUp } from "#src/ui/atoms/badges.tsx";

const time = (ms: number) =>
  new Date(ms).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });

/** "Sample · made up" for the bundled scans, "Your scan" for the person's. */
export function ScanOwner({ loaded }: { loaded: LoadedScan }) {
  return loaded.sample ? (
    <MadeUp>Sample · made up</MadeUp>
  ) : (
    <Badge tone="ok" title="A scan you added. It is kept in this browser only.">
      Your scan
    </Badge>
  );
}

/** The strip over a scan pane's content. */
export function ScanHead({ loaded, children }: { loaded: LoadedScan; children?: ReactNode }) {
  return (
    <header className="scan-head">
      <div className="scan-head-line">
        <b className="scan-head-title">{loaded.title}</b>
        <ScanOwner loaded={loaded} />
        <span className="scan-head-format">{formatInfo(loaded.format).label}</span>
        {loaded.addedAt ? <span className="scan-head-format">{time(loaded.addedAt)}</span> : null}
      </div>
      {children}
      {loaded.sample ? null : (
        <div className="scan-head-line">
          <span className="scan-note">Never leaves this browser.</span>
          <Button size="sm" tone="ghost" onClick={() => scanStore.forget(loaded.id)}>
            Forget this scan
          </Button>
        </div>
      )}
    </header>
  );
}
