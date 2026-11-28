/**
 * Every pane kind, in the one list the workspace registers, by area: the course, the packet lab, the live
 * measurements, and the scans the person brings.
 */
import { bytes } from "#src/panes/bytes/index.tsx";
import { compare } from "#src/panes/compare.tsx";
import { connection } from "#src/panes/connection/index.tsx";
import { devices } from "#src/panes/devices/index.tsx";
import { glossary } from "#src/panes/glossary.tsx";
import { ladder } from "#src/panes/ladder/index.tsx";
import { layers } from "#src/panes/layers/index.tsx";
import { lesson } from "#src/panes/lesson/index.tsx";
import { lessons } from "#src/panes/lessons.tsx";
import { packet } from "#src/panes/packet/index.tsx";
import { packets } from "#src/panes/packets/index.tsx";
import { path } from "#src/panes/path/index.tsx";
import { probe } from "#src/panes/probe/index.tsx";
import { scans } from "#src/panes/scans/index.tsx";
import { wifi } from "#src/panes/wifi/index.tsx";

export const kinds = [
  lessons,
  lesson,
  glossary,
  packets,
  packet,
  bytes,
  layers,
  ladder,
  compare,
  connection,
  probe,
  scans,
  wifi,
  devices,
  path,
];
