/** Opening a capture file of your own, by picker or drop: the packet list's, and a gate's for a file to open again. */
import { useState } from "react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { openCaptureFile } from "#src/packets/captures.ts";
import { useFileDrop, type FileDrop } from "#src/ui/molecules/file-drop.tsx";

/** A capture file being opened: the picker and drop target, whether it is being read, and why it couldn't be. */
export type OpenCapture = FileDrop & { busy: boolean; error?: string };

/** Open a capture file, by picker or drop, reporting its new id to `onOpened`. */
export function useOpenCapture(onOpened: (id: string) => void): OpenCapture {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const drop = useFileDrop({
    accept: ".pcap,.pcapng,.cap,.dmp,application/vnd.tcpdump.pcap",
    label: "Choose a capture file",
    onFiles: async ([file]) => {
      if (!file) return;
      setBusy(true);
      setError(undefined);
      try {
        onOpened(await openCaptureFile(file));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
  });
  return { ...drop, busy, error };
}

/** The button that opens a file with `file`'s picker; whoever made `file` renders its input, once. */
export function OpenButton({ file, label = "Open .pcap…" }: { file: OpenCapture; label?: string }) {
  return (
    <Button size="sm" onClick={file.pick} disabled={file.busy}>
      {file.busy ? "Reading…" : label}
    </Button>
  );
}
