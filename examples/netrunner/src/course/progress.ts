/**
 * How far the person has read, kept in the browser. It is a convenience, not state anyone depends on: storage can
 * be missing, full or refused (private windows, blocked site data), and then the course simply starts fresh every
 * visit. Every read and write is guarded (store.ts `stored`).
 */
import { createStore, stored } from "#src/store.ts";

/**
 * Per lesson: the page the person was last on, and every page they have opened, in order. Only pages opened count as
 * read: jumping from the first step to the self-check reads two pages, not all of them.
 */
export interface LessonProgress {
  step: number;
  read: number[];
}
export type Progress = Record<string, LessonProgress>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isPage = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/**
 * What was stored, kept only where it is the right shape: a corrupt entry is dropped, never thrown. An entry from
 * before pages were kept one by one (`reached`, the furthest page plus one) is read as every page up to it, which is
 * what it claimed.
 */
export function parseProgress(raw: string | null): Progress {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const out: Progress = {};
    for (const [id, v] of Object.entries(parsed)) {
      if (!isRecord(v) || typeof v.step !== "number" || v.step < 0) continue;
      const step = Math.floor(v.step);
      if (Array.isArray(v.read)) {
        out[id] = { step, read: [...new Set(v.read.filter(isPage))].sort((a, b) => a - b) };
      } else if (typeof v.reached === "number" && v.reached >= 0) {
        // Capped: no lesson has more than a dozen pages, and a corrupt number must not build a huge list.
        const reached = Math.min(Math.floor(v.reached), 64);
        out[id] = { step, read: Array.from({ length: reached }, (_, i) => i) };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** Record that the person is on `step` of a lesson. Returns the same object when nothing changes. */
export function visit(progress: Progress, id: string, step: number): Progress {
  const before = progress[id];
  const read = before?.read ?? [];
  const known = read.includes(step);
  if (before && before.step === step && known) return progress;
  return {
    ...progress,
    [id]: { step, read: known ? read : [...read, step].sort((a, b) => a - b) },
  };
}

/** How many of a lesson's first `pages` pages the person has opened. */
export const readCount = (progress: Progress, id: string, pages: number): number =>
  (progress[id]?.read ?? []).filter((p) => p < pages).length;

/** 0 to 1: the share of a lesson's pages (its steps and its check) the person has opened. */
export function fraction(progress: Progress, id: string, pages: number): number {
  return pages > 0 ? readCount(progress, id, pages) / pages : 0;
}

// Under the app's first name (Handshake), so a visitor's progress survives the rename.
const saved = stored("handshake.course.progress", parseProgress);

/** The person's progress, loaded once from the browser and saved back on every change. */
export const progressStore = createStore<Progress>(saved.read());

export function recordVisit(id: string, step: number) {
  const next = visit(progressStore.get(), id, step);
  if (next === progressStore.get()) return;
  progressStore.set(next);
  saved.write(next);
}
