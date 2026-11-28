/**
 * The gates a packet pane puts its content behind: the capture loading, failed, or a file from an earlier session that
 * has to be opened again, and a packet number past the end.
 */
import { useEffect, type ReactNode } from "react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import {
  captureState,
  captureStore,
  loadCapture,
  type CaptureState,
} from "#src/packets/captures.ts";
import type { Capture, Packet } from "#src/packets/types.ts";
import { Empty, Failed, Loading } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";
import { OpenButton, useOpenCapture } from "./open-capture";

/** A capture from the store, loaded when it is first asked for. */
export function useCapture(id: string): CaptureState {
  useEffect(() => loadCapture(id), [id]);
  return useStore(captureStore, (all) => captureState(all, id));
}

/** Opening the file a capture came from again: the button, its input, and why the file couldn't be read. */
function OpenAgain({ onOpened }: { onOpened: (id: string) => void }) {
  const file = useOpenCapture(onOpened);
  return (
    <>
      <OpenButton file={file} label="Open the file again" />
      {file.input}
      {file.error ? (
        <Alert tone="danger" title="That file can't be read" className="pk-open-error">
          {file.error}
        </Alert>
      ) : null}
    </>
  );
}

/**
 * A capture's states before the content: loading (with progress for a big file), failed, and missing (a file from
 * an earlier session: its bytes were never stored, so the person opens it again, and `onOpened` gets its id).
 */
export function CaptureGate({
  id,
  onOpened,
  children,
}: {
  id: string;
  onOpened: (id: string) => void;
  children: (capture: Capture) => ReactNode;
}) {
  const state = useCapture(id);
  switch (state.status) {
    case "loading":
      return (
        <Loading
          label={
            state.total
              ? `Dissecting ${state.done.toLocaleString("en")} of ${state.total.toLocaleString("en")} packets`
              : "Building the capture"
          }
        />
      );
    case "failed":
      return <Failed title="The capture could not be built">{state.message}</Failed>;
    case "missing":
      return (
        <Empty
          title="This capture was a file you opened"
          action={<OpenAgain onOpened={onOpened} />}
        >
          Files are read in the tab that opened them and never stored or uploaded, so after a reload
          the packets are gone. Open the same file again and these panes pick up where they were.
        </Empty>
      );
    case "ready":
      return <>{children(state.capture)}</>;
  }
}

/** One packet of a capture, behind the capture's gate, or why it is not there. */
export function PacketGate({
  capture: id,
  n,
  onOpened,
  children,
}: {
  capture: string;
  n: number;
  onOpened: (id: string) => void;
  children: (capture: Capture, p: Packet) => ReactNode;
}) {
  return (
    <CaptureGate id={id} onOpened={onOpened}>
      {(capture) => {
        const p = capture.packets[n - 1];
        return p ? (
          children(capture, p)
        ) : (
          <Empty title={`${capture.title} has no packet ${n}`}>
            It has {capture.packets.length} packets.
          </Empty>
        );
      }}
    </CaptureGate>
  );
}
