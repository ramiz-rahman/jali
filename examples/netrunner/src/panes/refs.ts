/**
 * What a ref (a pane's object, a list's selection) names, read once and typed. A ref's params come from links,
 * storage and lessons as plain values, so each reader checks the kind and the params and gives undefined for anything
 * else.
 *
 * Refs are made by calling a kind (`packet({ capture, n })`). The Scans pane's are made here instead: it opens the
 * Wi-Fi, Devices and Path panes, each of them offers a way back to it, and an import cycle would leave a kind
 * undefined while the others are made.
 */
import type { ObjectRef } from "jali-layout";
import { LESSONS } from "#src/course/lessons/index.ts";
import { resolveTarget, type Resolved } from "#src/course/refs.ts";
import type { Target } from "#src/course/types.ts";
import { captureMark } from "#src/packets/captures.ts";
import { scanKindOf } from "#src/scans/kinds.ts";
import type { ScanKind } from "#src/scans/types.ts";

/** A packet of a capture, by number: what the packet list and a lesson's step select, and the packet panes show. */
export interface PacketAt {
  capture: string;
  n: number;
}

/** The packet `ref` names, if it names one. */
export function packetOf(ref: ObjectRef | undefined): PacketAt | undefined {
  if (ref?.kind !== "packet") return undefined;
  const { capture, n } = ref.params;
  return typeof capture === "string" && Number.isFinite(Number(n))
    ? { capture, n: Number(n) }
    : undefined;
}

/** The ref a lesson's target names: a pane's ref as it is, a packet by its mark in its capture. */
export const targetRef = (target: Target): Resolved => resolveTarget(target, captureMark);

/** The packet the course's first step shows: the course's tools open on it, so nothing moves when the lesson selects it. */
export function courseStart(): PacketAt | undefined {
  const shown = LESSONS[0]?.steps[0]?.show;
  const resolved = shown ? targetRef(shown) : undefined;
  return resolved?.ok ? packetOf(resolved.ref) : undefined;
}

/** The lesson `ref` names, by id, if it names one. */
export function lessonIdOf(ref: ObjectRef | undefined): string | undefined {
  const id = ref?.kind === "lesson" ? ref.params.id : undefined;
  return typeof id === "string" ? id : undefined;
}

/** The loaded scan `ref` names, by id, if it is a scan pane's ref. */
export function scanIdOf(ref: ObjectRef | undefined): string | undefined {
  const scan = ref && scanKindOf(ref.kind) ? ref.params.scan : undefined;
  return typeof scan === "string" ? scan : undefined;
}

/** The Scans pane. */
export const scansRef: ObjectRef = { kind: "scans", params: {} };

/** A loaded scan, in the pane that reads its kind: a scan pane's kind is its scan's kind. */
export const scanRef = (kind: ScanKind, scan: string): ObjectRef => ({ kind, params: { scan } });
