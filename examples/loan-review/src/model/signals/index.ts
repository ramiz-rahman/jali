/**
 * What an underwriter should notice before deciding, grouped by the three Cs of underwriting (credit, capacity,
 * collateral) and the loan itself. Each area's check is its own module; this one names the areas and sorts what
 * they find, most severe first. A finding is a note (a line of text) or one of the ratios the application qualifies
 * on (credit score, DTI, reserves, LTV), which its check measures against the program's limit as a gauge: the check
 * that decides a ratio's tone draws it too, so the number, its limit and its verdict are worked out once. Pure.
 */
import type { Case } from "../case";
import type { Qualifying } from "../underwriting";
import { capacity } from "./capacity";
import { collateral } from "./collateral";
import { credit } from "./credit";
import { loan } from "./loan";

export type Tone = "ok" | "warn" | "risk" | "info";
export type Area = "credit" | "capacity" | "collateral" | "loan";
/** The ratios an application qualifies on, in the order the Application view reads them. */
export const RATIO_ORDER = ["ltv", "dti", "score", "reserves"] as const;
export type RatioId = (typeof RATIO_ORDER)[number];
/** What a note is about. */
type NoteId =
  | "history"
  | "employment"
  | "appraisal"
  | "flood"
  | "condo"
  | "mi"
  | "limit"
  | "benefit"
  | "cashout"
  | "second"
  | "occupancy"
  | "arm";

/** A ratio against its program's limit, as a gauge draws it. */
export interface RatioGauge {
  /** Its name: "LTV", "Credit score". */
  label: string;
  /** What it reads, as shown: "78.4%", "742". */
  value: string;
  /** Where it sits on its scale, in the scale's units. */
  at: number;
  /** Where the program's limit sits, in the same units. */
  limit: number;
  /** The scale's ends. */
  scale: [min: number, max: number];
  /** The limit, said: "max 97%", "min 620", "need 2 mo". */
  limitLabel: string;
  /** What it is read on: "on $485,000", "housing 28.1%". */
  note: string;
}

/** What one area's check finds: a note, or a ratio with its gauge. The area is the check's. */
export type Finding =
  | { kind: "note"; id: NoteId; tone: Tone; text: string; detail?: string }
  | { kind: "ratio"; id: RatioId; tone: Tone; gauge: RatioGauge };
export type Signal = Finding & { area: Area };
/** A ratio's signal. */
export type RatioSignal = Extract<Signal, { kind: "ratio" }>;

/** One area's check: what it finds in a case, given how it qualifies (undefined until that loads). */
export type AreaCheck = (theCase: Case, qualifying: Qualifying | undefined) => Finding[];

export const AREAS: { id: Area; label: string; check: AreaCheck }[] = [
  { id: "credit", label: "Credit", check: credit },
  { id: "capacity", label: "Capacity", check: capacity },
  { id: "collateral", label: "Collateral", check: collateral },
  { id: "loan", label: "Loan", check: loan },
];

const SEVERITY: Record<Tone, number> = { risk: 0, warn: 1, info: 2, ok: 3 };

/** Every area's signals, most severe first. */
export const signalsOf = (theCase: Case, qualifying: Qualifying | undefined): Signal[] =>
  AREAS.flatMap(({ id, check }) =>
    check(theCase, qualifying).map((finding) => ({ ...finding, area: id })),
  ).sort((x, y) => SEVERITY[x.tone] - SEVERITY[y.tone]);

/** The ratio signals among `signals`, in `RATIO_ORDER`. */
export const ratiosIn = (signals: Signal[]): RatioSignal[] =>
  RATIO_ORDER.flatMap((id) =>
    signals.filter((s): s is RatioSignal => s.kind === "ratio" && s.id === id),
  );
