/**
 * Where the chart's bars and labels go, as plain functions of the bars and the width: how many minutes a 1D bar
 * covers, how many slots the chart has, and which bars get a time on the axis.
 */
import { aggregate, daySpan, MINUTE } from "../../market/bars";
import type { Bar, Instrument, Range } from "../../market/types";
import * as f from "../../ui/format";

export const AXIS_W = 64; // the price axis, on the right
export const AXIS_H = 20; // the time axis, below

/** Minutes a 1D bar may cover: the fewest that keep a candle 5px wide. */
const BUCKETS = [1, 2, 5, 10, 15, 30];
/** Slots across a 5D chart: five days of 48 half hours. */
const SLOTS_5D = 5 * 48;

/**
 * The bars to draw and the slots to draw them in. Today comes by the minute (up to 1,440 bars): a narrow chart merges
 * them into wider bars that read better, and its slots are the whole day, so today's line fills in as the day goes
 * on.
 */
export function fit(raw: readonly Bar[], inst: Instrument, range: Range, width: number) {
  if (range !== "1D") return { bars: raw, slots: range === "5D" ? SLOTS_5D : raw.length };
  const day = daySpan(inst);
  const bucket =
    BUCKETS.find((m) => m >= day.bar && (width - AXIS_W) / (day.minutes / m) >= 5) ?? 30;
  const first = raw[0];
  const bars = bucket > day.bar && first ? aggregate(raw, bucket * MINUTE, first.time) : raw;
  return { bars, slots: day.minutes / bucket };
}

/** A price on the axis: a round number too long for it (100,000.0) loses its decimals. */
export function axisPrice(inst: Instrument, t: number) {
  const text = f.price(inst, t);
  return text.length > 8 && Number.isInteger(t) ? f.int(t) : text;
}

/** About how wide a time label is ("09:00", "Sept", "Mon"), in px, with room around it. */
const TIME_LABEL_W = 44;

/**
 * The time labels that fit, by where they sit (`at`, px from the plot's left): none cut by the plot's edges, and each
 * clear of the one before, so a narrow chart shows fewer hours rather than a crowd of them.
 */
export function fittingLabels<T extends { at: number }>(labels: readonly T[], width: number): T[] {
  const out: T[] = [];
  for (const l of labels) {
    if (l.at < TIME_LABEL_W / 2 || l.at > width - TIME_LABEL_W / 2) continue;
    const before = out[out.length - 1];
    if (before && l.at - before.at < TIME_LABEL_W) continue;
    out.push(l);
  }
  return out;
}

type TimeLabels = (bars: readonly Bar[], slots: number, dayMinutes: number) => TimeLabel[];
interface TimeLabel {
  i: number;
  label: string;
}

/** Today: every third hour of the day, including the ones still to come. */
const hourLabels: TimeLabels = (bars, slots, dayMinutes) => {
  const out: TimeLabel[] = [];
  const first = bars[0];
  if (!first) return out;
  const open = first.time;
  const perSlot = (dayMinutes / slots) * MINUTE;
  const hours = 3;
  const start = new Date(open);
  start.setMinutes(0, 0, 0);
  start.setHours(Math.ceil((start.getHours() + (open > start.getTime() ? 1 : 0)) / hours) * hours);
  for (let t = start.getTime(); t < open + dayMinutes * MINUTE; t += hours * 60 * MINUTE)
    out.push({ i: Math.round((t - open) / perSlot), label: f.hhmm(t) });
  return out;
};

/** A label on each bar that `label` names, from its time and the bar before's (null for the first). */
const barLabels =
  (label: (time: number, d: Date, prev: Date | null) => string | undefined): TimeLabels =>
  (bars) =>
    bars.flatMap((b, i) => {
      const before = bars[i - 1];
      const text = label(b.time, new Date(b.time), before ? new Date(before.time) : null);
      return text === undefined ? [] : [{ i, label: text }];
    });

const monthly = barLabels((_, d, prev) =>
  prev && prev.getMonth() !== d.getMonth()
    ? d.toLocaleDateString("en-GB", { month: "short" })
    : undefined,
);

/** How each range reads its time: a bar's in the readout, and where the axis gets a label. */
const TIME: Record<Range, { barTime: (time: number) => string; labels: TimeLabels }> = {
  // The minute; every third hour.
  "1D": { barTime: f.hhmm, labels: hourLabels },
  // The day and minute; each day.
  "5D": {
    barTime: (t) => `${f.weekday(t)} ${f.hhmm(t)}`,
    labels: barLabels((t, d, prev) =>
      !prev || prev.getDate() !== d.getDate() ? f.weekday(t) : undefined,
    ),
  },
  // The date; each week, or each month.
  "1M": {
    barTime: f.day,
    labels: barLabels((t, d, prev) => (prev && d.getDay() < prev.getDay() ? f.day(t) : undefined)),
  },
  "6M": { barTime: f.day, labels: monthly },
  "1Y": { barTime: f.day, labels: monthly },
};

/** A bar's time in the readout: the minute today, the day and minute over five days, the date beyond. */
export const barTime = (range: Range, time: number) => TIME[range].barTime(time);

/** Where the time axis gets a label: every third hour today, each day over 5D, each week or month beyond. */
export const timeLabels = (bars: readonly Bar[], range: Range, slots: number, dayMinutes: number) =>
  TIME[range].labels(bars, slots, dayMinutes);
