/** The packet list's ⌘K commands: open a tool for the packet beside, step to the next flagged packet, open a file. */
import { keyHint, type PaneCommand } from "jali-layout";
import type { PaneProps } from "jali-layout/react";
import { DEFAULT_COMPARISON } from "#src/packets/captures.ts";
import { isRetransmission } from "#src/packets/tcp-analysis.ts";
import type { Capture, Packet } from "#src/packets/types.ts";
import { bytes } from "../bytes";
import { compare } from "../compare";
import type { Lab } from "../lab";
import { ladder } from "../ladder";
import { layers } from "../layers";
import { packet } from "../packet";
import type { usePacketCursor } from "./use-cursor";

export const isFlagged = (p: Packet) => p.analysis.length > 0;

export function listCommands({
  capture,
  rows,
  cursor: { cursorN, current, of, moveTo },
  lab,
  openBeside,
  pickFile,
  filterText,
  clearFilter,
}: {
  capture: Capture;
  rows: readonly Packet[];
  cursor: ReturnType<typeof usePacketCursor>;
  lab: Lab;
  openBeside: PaneProps["openBeside"];
  pickFile: () => void;
  filterText: string;
  clearFilter: () => void;
}): PaneCommand[] {
  const nextWhere = (test: (p: Packet) => boolean) => {
    const from = cursorN ?? 0;
    const next = rows.find((p) => p.n > from && test(p)) ?? rows.find(test);
    if (next) moveTo(next.n);
  };
  const noPacket = current ? false : "No packet selected";
  return [
    {
      id: "open-packet",
      title: current ? `Open packet ${current.n}'s dissection beside` : "Open dissection beside",
      keys: keyHint("Enter"),
      disabled: noPacket,
      run: () => current && lab.open(packet(of(current.n))),
    },
    {
      id: "open-bytes",
      title: "Open bytes beside",
      disabled: noPacket,
      run: () => current && lab.open(bytes(of(current.n))),
    },
    {
      id: "open-layers",
      title: "Open layers beside",
      disabled: noPacket,
      run: () => current && lab.open(layers(of(current.n))),
    },
    {
      id: "open-ladder",
      title: "Open ladder diagram beside",
      run: () => lab.open(ladder({ capture: capture.id })),
    },
    {
      id: "compare",
      title: "Compare TLS 1.3 over TCP with HTTP/3 over QUIC beside",
      run: () => openBeside(compare(DEFAULT_COMPARISON)),
    },
    {
      id: "next-retransmission",
      title: "Next retransmission",
      disabled: rows.some(isRetransmission) ? false : "No retransmissions in these packets",
      run: () => nextWhere(isRetransmission),
    },
    {
      id: "next-flagged",
      title: "Next TCP analysis flag",
      disabled: rows.some(isFlagged) ? false : "No TCP analysis flags in these packets",
      run: () => nextWhere(isFlagged),
    },
    { id: "open-file", title: "Open a capture file…", run: pickFile },
    {
      id: "clear-filter",
      title: "Clear the display filter",
      disabled: filterText ? false : "No filter set",
      run: clearFilter,
    },
  ];
}
