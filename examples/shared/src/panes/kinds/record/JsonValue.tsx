import { formatJson } from "../../format";

const JSON_CUT = 72;
/** A JSON value: compact and monospaced, cut short, with an expander that shows it indented. */
export function JsonValue({ text, open, toggle }: { text: string; open: boolean; toggle(): void }) {
  const compact = formatJson(text);
  const long = compact.length > JSON_CUT || compact.includes("\n");
  return (
    <div className="pk-json">
      {open ? (
        <pre>{formatJson(text, true)}</pre>
      ) : (
        <code>{long ? `${compact.slice(0, JSON_CUT)}…` : compact}</code>
      )}
      {long && (
        <button className="pk-link" aria-expanded={open} onClick={toggle}>
          {open ? "Collapse" : "Expand"}
        </button>
      )}
    </div>
  );
}
