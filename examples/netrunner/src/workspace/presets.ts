/**
 * The layouts to start from, in the top bar and in ⌘K as "Layout: …". The course comes first: the app opens on a
 * lesson with the tools it drives beside it.
 *
 * In each layout one pane is the list the others follow (`linkedTo` its id, `follows: true`): the lesson in the
 * course, the packet list in the lab, the Scans pane at home. The lesson is itself a follower of the outline.
 */
import { column, pane, row, tabs, type PresetOptions } from "jali-layout";
import { LESSONS } from "#src/course/lessons/index.ts";
import { resolveTarget } from "#src/course/refs.ts";
import { captureMark } from "#src/packets/captures.ts";
import { SAMPLE_IDS } from "#src/scans/store.ts";
import { bytes } from "#src/panes/bytes/index.tsx";
import { connection } from "#src/panes/connection/index.tsx";
import { devices } from "#src/panes/devices/index.tsx";
import { ladder } from "#src/panes/ladder/index.tsx";
import { layers } from "#src/panes/layers/index.tsx";
import { lesson } from "#src/panes/lesson.tsx";
import { lessons } from "#src/panes/lessons.tsx";
import { packet } from "#src/panes/packet/index.tsx";
import { packets } from "#src/panes/packets/index.tsx";
import { packetOf } from "#src/panes/refs.ts";
import { LAB_PLACE } from "#src/panes/lab.ts";
import { path } from "#src/panes/path/index.tsx";
import { probe } from "#src/panes/probe/index.tsx";
import { scans } from "#src/panes/scans/index.tsx";
import { wifi } from "#src/panes/wifi/index.tsx";

/** Where the packet lab opens: the first packet of the TCP connection. */
const LAB = { capture: "tcp-lifecycle", n: 1 };

/**
 * The course opens on its first lesson, and its tools on the packet that lesson's first step shows. A follower that
 * already shows something keeps it when the layout arrives (the layout's word wins), so the layout has to agree
 * with the lesson from the start.
 */
const firstLesson = LESSONS[0];
const firstShown = firstLesson?.steps[0]?.show;
const firstRef = firstShown ? resolveTarget(firstShown, captureMark) : undefined;
const start = (firstRef?.ok ? packetOf(firstRef.ref) : undefined) ?? LAB;

const toLesson = { linkedTo: "lesson", follows: true } as const;
const toPackets = { linkedTo: "packets", follows: true } as const;
const toScans = { linkedTo: "scans", follows: true } as const;

export const presets: PresetOptions[] = [
  {
    id: "course",
    label: "Course",
    // People start in the lesson, not its table of contents: on a phone it is the pane they see.
    focus: "lesson",
    layout: row(
      pane(lessons(), { id: "course", weight: 0.75 }),
      pane(lesson({ id: firstLesson?.id ?? "", step: 0 }), {
        id: "lesson",
        linkedTo: "course",
        follows: true,
        weight: 1.5,
      }),
      // The evidence: the packet the step is about, and under it its layers, its bytes or the conversation, one at a
      // time. The lessons name these tabs ("the Layers tab"), and the first lesson starts on the layers.
      column(
        { weight: 1.3 },
        // The lab's place: a step about Wi-Fi or the connection shows that tool here, and a packet step the packet.
        pane(packet(start), { id: LAB_PLACE.id, ...toLesson, weight: 1.1 }),
        tabs(
          pane(layers(start), { id: "layers", ...toLesson }),
          pane(bytes(start), { id: "bytes", ...toLesson }),
          pane(ladder({ capture: start.capture }), { id: "ladder", ...toLesson }),
        ),
      ),
    ),
  },
  {
    id: "lab",
    label: "Packet lab",
    // The list gets the width it needs for one line a packet, with the conversation under it; the packet's
    // dissection beside them, and its bytes or layers under that, one at a time.
    layout: row(
      column(
        { weight: 1.6 },
        pane(packets({ capture: LAB.capture }), { id: "packets", weight: 1.4 }),
        pane(ladder({ capture: LAB.capture }), { id: "ladder", ...toPackets }),
      ),
      column(
        pane(packet(LAB), { id: "packet", ...toPackets, weight: 1.2 }),
        tabs(
          pane(bytes(LAB), { id: "bytes", ...toPackets }),
          pane(layers(LAB), { id: "layers", ...toPackets }),
        ),
      ),
    ),
  },
  {
    id: "connection",
    label: "Connection",
    layout: row(
      pane(connection(), { id: "connection", weight: 1.2 }),
      pane(probe({ domain: "cloudflare.com" }), { id: "probe" }),
    ),
  },
  {
    id: "home",
    label: "Home network",
    // People start on the Wi-Fi scan, not the list of scans: on a phone it is the pane they see.
    focus: "wifi",
    // Wi-Fi and Devices share the middle as tabs, each with the full height its map needs; the route runs down the
    // right.
    layout: row(
      pane(scans(), { id: "scans", weight: 0.85 }),
      tabs(
        { weight: 1.4 },
        pane(wifi({ scan: SAMPLE_IDS.wifi }), { id: "wifi", ...toScans }),
        pane(devices({ scan: SAMPLE_IDS.devices }), { id: "devices", ...toScans }),
      ),
      pane(path({ scan: SAMPLE_IDS.path }), { id: "path", ...toScans, weight: 0.9 }),
    ),
  },
];
