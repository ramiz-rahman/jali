/**
 * Loan review's workspace: one curated page and nothing else. With a page and no layout or presets, Jali opens the
 * page and stays in it, so there is no free workspace to leave to. It is made once the parties are read (data/parties.ts),
 * since the page binds its views from them.
 */
import { createJali, type Jali, type JaliOptions } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { dock, docks } from "jali-layout/docks";
import { makerCommand } from "@jali-examples/shared/maker/maker";
import { loanReviewKinds, notesKind } from "./kinds";
import { chromeCommands } from "./commands";
import type { Parties } from "../data/parties";
import { LOAN_REVIEW, loanReviewPage } from "./page";
import { allowFor, PERSONA } from "./persona";

/** What Loan review's workspace is made of, its page bound from `parties`. */
export const loanReviewOptions = (parties: Parties) =>
  ({
    panes: loanReviewKinds,
    page: loanReviewPage(parties),
    features: [
      ...defaultFeatures(),
      docks([
        dock("notes", notesKind({}), {
          at: "right",
          places: ["left", "right", "bottom", "top", "float"],
          size: {
            width: { min: 260, default: 340, max: 0.45 },
            height: { min: 200, default: 300, max: 0.45 },
          },
          label: "Reviewer notes",
        }),
      ]),
    ],
    commands: [...chromeCommands, makerCommand],
    name: LOAN_REVIEW.name,
    storage: "loan-review",
    // The app is the whole page and has no <main> of its own: the panes are it.
    landmark: "main",
  }) satisfies JaliOptions;

/** The instance, for the persona the address names (persona.ts). */
export const createLoanReview = (parties: Parties): Jali =>
  createJali({ ...loanReviewOptions(parties), allow: allowFor(PERSONA) });
