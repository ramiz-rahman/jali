/**
 * Loan review: reads who each application is for from the sample database, then makes the workspace (its page binds
 * views from those parties) and mounts it.
 */
import { createDataLayer } from "@jali-examples/shared/data";
import { loanBook } from "./data/loan-book";
import { start } from "@jali-examples/shared/start";
import { loadParties } from "./data/parties";
import { LOAN_REVIEW } from "./workspace/page";
import { createLoanReview } from "./workspace";
// Loan review's styles, in cascade order, after the shared shell's and panes' (which the imports above bring): the
// page around the views, the parts the views share, Overview's grid. Then its face, Be Vietnam Pro (Fontsource, SIL
// Open Font License), and its theme, last so it wins over the shared shell's tokens (theme.css says why).
import "./shell/queue/queue.css";
import "./shell/header.css";
import "./styles/layout.css";
import "./styles/links.css";
import "./styles/marks.css";
import "./styles/figures.css";
import "./panes/overview/overview.css";
import "./panes/notes/notes.css";
import "@fontsource/be-vietnam-pro/latin-400.css";
import "@fontsource/be-vietnam-pro/latin-500.css";
import "@fontsource/be-vietnam-pro/latin-600.css";
import "./styles/theme.css";

const data = createDataLayer(loanBook);
void loadParties(data.api).then((parties) => start(createLoanReview(parties), LOAN_REVIEW, data));
