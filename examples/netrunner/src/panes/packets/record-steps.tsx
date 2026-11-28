/** How to record a capture of your own, under the packet list's help. */
import { MAX_FILE_BYTES } from "#src/packets/captures.ts";

/** How to record a capture of your own, on each OS. */
export function RecordSteps() {
  return (
    <div className="pk-record">
      <p>
        <b>macOS, Linux:</b> <code>sudo tcpdump -i en0 -w home.pcap</code>, then Ctrl+C. On Linux
        the interface is often <code>wlan0</code> or <code>eth0</code>; <code>-i any</code> takes
        them all (as Linux cooked frames). Add <code>-c 5000</code> to stop by itself.
      </p>
      <p>
        <b>Wireshark</b> on any OS: pick the interface, start, stop, File › Save As, pcapng.
      </p>
      <p>
        <b>Windows, nothing installed:</b> in an admin terminal,{" "}
        <code>pktmon start --capture --pkt-size 0</code>, then <code>pktmon stop</code> and{" "}
        <code>pktmon etl2pcap PktMon.etl -o home.pcapng</code>.
      </p>
      <p>
        The file is read in this tab and never uploaded. Up to {MAX_FILE_BYTES / 1024 / 1024} MB.
        Only on networks you are allowed to watch.
      </p>
    </div>
  );
}
