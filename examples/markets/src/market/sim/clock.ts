/**
 * The made-up markets' calendar. They trade around the clock, beside the real crypto, and a day is a UTC calendar
 * day: its previous close is the price at midnight UTC. Within a day, prices are fixed every 15 seconds (a slot);
 * live ticks run between two slots.
 */
import { MINUTE } from "../bars";

export const DAY_MS = 24 * 60 * MINUTE;
export const SLOT_MS = 15_000;
/** Slots in a day: 5,760. */
export const SLOTS = DAY_MS / SLOT_MS;
export const SLOTS_PER_MINUTE = MINUTE / SLOT_MS;
/** Days in a year, for volatility: the markets trade every day. */
export const YEAR_DAYS = 365;

/** The UTC day `time` falls in, as a whole number of days since 1970. */
export const dayOf = (time: number) => Math.floor(time / DAY_MS);
export const dayStart = (day: number) => day * DAY_MS;

/**
 * The day whose previous close is the instrument table's price (instruments.ts): Friday 27 November 2026. Prices walk
 * away from it both ways, so for months either side they stay near the table, and the starting book's average prices
 * (model/ledger.ts) stay near the market.
 */
export const ANCHOR_DAY = dayOf(Date.UTC(2026, 10, 27));
