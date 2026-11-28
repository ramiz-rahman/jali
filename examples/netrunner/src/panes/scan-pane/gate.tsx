/**
 * The gate a scan pane puts its content behind: the scan it was given, typed as its kind, or why it is not there. And
 * every loaded scan, for the panes that list them.
 */
import type { ReactNode } from "react";
import type { PaneProps } from "jali-layout/react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { kindName } from "#src/scans/kinds.ts";
import { isKind, scanStore, type LoadedScan } from "#src/scans/store.ts";
import type { ScanKind } from "#src/scans/types.ts";
import { Empty } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";
import { scanRef, scansRef } from "../refs";

/** Every loaded scan, the person's newest first, then the samples. */
export const useScans = () => useStore(scanStore.state, (s) => s.scans);

/**
 * The scan a pane shows, typed as the pane's kind, or the pane's empty state: the id is not loaded (forgotten, or
 * a link from another browser: scans do not travel), or it is a scan of another kind.
 */
export function ScanGate<K extends ScanKind>({
  id,
  kind,
  openBeside,
  openHere,
  children,
}: Pick<PaneProps, "openBeside" | "openHere"> & {
  id: string;
  kind: K;
  children: (loaded: LoadedScan<K>) => ReactNode;
}) {
  const loaded = useStore(scanStore.state, (s) => s.scans.find((x) => x.id === id));
  if (!loaded) {
    return (
      <Empty
        title={`No ${kindName(kind)} scan called ${id}`}
        action={
          <Button tone="primary" onClick={() => openBeside(scansRef)}>
            Open Scans
          </Button>
        }
      >
        Scans stay in the browser that made them, so a link or a reload may not find one. Open Scans
        to run a command and paste its output, or to use the made-up samples.
      </Empty>
    );
  }
  if (!isKind(loaded, kind)) {
    return (
      <Empty
        title={`This is a ${kindName(loaded.scan.kind)} scan`}
        action={
          <Button tone="primary" onClick={() => openHere(scanRef(loaded.scan.kind, loaded.id))}>
            Show it as {kindName(loaded.scan.kind)}
          </Button>
        }
      >
        {loaded.title} is not {kindName(kind)} data. The {kindName(loaded.scan.kind)} pane reads it.
      </Empty>
    );
  }
  return <>{children(loaded)}</>;
}
