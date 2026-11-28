/**
 * An application assessed, once: how it qualifies, what to notice (the signals, the ratios among them with their
 * gauges), and the borrower's mortgages and payments summed up. Overview and the Application view both read this,
 * so a gauge and its tone come from one place. Pure.
 */
import type { Case } from "./case";
import { ratiosIn, signalsOf, type RatioSignal, type Signal } from "./signals";
import { bookOf, paidOf, qualify, type Book, type Paid, type Qualifying } from "./underwriting";

export interface Assessment {
  /** How it qualifies, once the borrower, the home and the borrower's mortgages have loaded. */
  qualifying?: Qualifying | undefined;
  /** What to notice, most severe first. */
  signals: Signal[];
  /** How many signals fail a guideline, and how many need a look. */
  tally: { risk: number; warn: number };
  /** The ratio signals (LTV, DTI, credit score, reserves), each with its gauge, in the order the Application view reads them. */
  ratios: RatioSignal[];
  /** The borrower's mortgages with us, summed up. */
  book?: Book | undefined;
  /** Their payments, summed up. */
  paid?: Paid | undefined;
}

/** Assesses a case: what has loaded of it is assessed, and what needs the rest waits for it. */
export function assess(theCase: Case): Assessment {
  const { app, borrower, property, mortgages, payments } = theCase;
  const qualifying =
    borrower && property && mortgages ? qualify(app, borrower, property, mortgages) : undefined;
  const signals = signalsOf(theCase, qualifying);
  return {
    qualifying,
    signals,
    tally: {
      risk: signals.filter((s) => s.tone === "risk").length,
      warn: signals.filter((s) => s.tone === "warn").length,
    },
    ratios: ratiosIn(signals),
    book: mortgages && bookOf(mortgages),
    paid: payments && paidOf(payments),
  };
}
