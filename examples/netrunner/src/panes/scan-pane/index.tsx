/**
 * A pane that reads one kind of scan: Wi-Fi, Devices or Path. Each is made the same way and differs only in its body,
 * so the kind is made here once:
 *
 *  - its kind is its scan's kind, and its params are `{ scan }`, the loaded scan's id, so a Scans pane it is linked to
 *    moves it by selecting another scan of that kind;
 *  - its body sits under the strip that says whose scan it is, behind the states of a scan that isn't loaded here or
 *    is of another kind, and gets the scan typed as its kind's.
 */
import type { ComponentType } from "react";
import { definePane, type PaneOptionsReact, type PaneProps } from "jali-layout/react";
import type { LoadedScan } from "#src/scans/store.ts";
import type { ScanKind } from "#src/scans/types.ts";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { ScanGate } from "./gate";
import { ScanHead } from "./head";

const scanParams = { scan: String };

type Params = { scan: string };

export type ScanPaneProps<K extends ScanKind> = PaneProps<typeof scanParams> & {
  loaded: LoadedScan<K>;
};

type ScanPaneOptions<K extends ScanKind> = Omit<
  PaneOptionsReact<Params>,
  "params" | "Component"
> & {
  Body: ComponentType<ScanPaneProps<K>>;
};

export function defineScanPane<const K extends ScanKind>(
  kind: K,
  { Body, ...options }: ScanPaneOptions<K>,
) {
  function ScanPane(props: PaneProps<typeof scanParams>) {
    return (
      <PaneBody className={kind}>
        <ScanGate
          id={props.params.scan}
          kind={kind}
          openBeside={props.openBeside}
          openHere={props.openHere}
        >
          {(loaded) => (
            <>
              <ScanHead loaded={loaded} />
              <Body {...props} loaded={loaded} />
            </>
          )}
        </ScanGate>
      </PaneBody>
    );
  }
  ScanPane.displayName = `ScanPane(${kind})`;
  return definePane(kind, { ...options, params: scanParams, Component: ScanPane });
}
