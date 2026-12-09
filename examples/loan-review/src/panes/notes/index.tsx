/**
 * Reviewer's notes dock: app-lifetime scratchpad for underwriting notes, kept per application via `usePaneState` so
 * notes stay intact as the reviewer moves through the queue or moves the dock between edges, float, and pop-out.
 */
import { useJaliState, usePaneState } from "jali-layout/react";
import { useApplication } from "../../data/hooks";
import { household } from "../../model/words";

export function ReviewerNotesPane() {
  const item = useJaliState((s) => s.page?.item);
  const id = typeof item === "number" ? item : 0;
  const { borrower } = useApplication(id);
  const [byItem, setByItem] = usePaneState<Record<string, string>>("notes", {});
  const key = String(item ?? "default");
  const text = byItem[key] ?? "";
  const who = borrower ? household(borrower.name, borrower.co_borrower) : undefined;
  const label = item !== undefined ? `Reviewer notes for application #${item}` : "Reviewer notes";

  return (
    <div className="rv-notes">
      <div className="rv-notes-head">
        <span className="rv-notes-kicker">
          {item !== undefined ? `Application #${item}` : "Current application"}
        </span>
        {who ? <strong className="rv-notes-who">{who}</strong> : null}
      </div>
      <textarea
        className="rv-notes-field"
        aria-label={label}
        placeholder="Jot down verification findings, conditions to request, or questions for the loan officer…"
        value={text}
        onChange={(e) => setByItem({ ...byItem, [key]: e.target.value })}
      />
      <div className="rv-notes-foot">
        <span>{text.length ? `${text.length} characters` : "Saved per application"}</span>
      </div>
    </div>
  );
}
