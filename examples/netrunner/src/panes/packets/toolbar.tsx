/** Over the packet list: the capture to read, the display filter, what the filter leaves, and a file of your own. */
import { Select } from "#src/vendor/cyberspec/components/ui/select.tsx";
import { TextField } from "#src/vendor/cyberspec/components/ui/text-field.tsx";
import { CAPTURES } from "#src/packets/captures.ts";
import type { Filter } from "#src/packets/filter.ts";
import type { Capture } from "#src/packets/types.ts";
import { OpenButton, type OpenCapture } from "../packet-pane/open-capture";

const count = (n: number) => n.toLocaleString("en");

export function Toolbar({
  capture,
  shown,
  filter,
  filterText,
  setFilterText,
  file,
  onCapture,
}: {
  capture: Capture;
  /** How many packets the filter leaves. */
  shown: number;
  filter: Filter;
  filterText: string;
  setFilterText: (text: string) => void;
  file: OpenCapture;
  /** Another capture was picked, by id. */
  onCapture: (id: string) => void;
}) {
  const options = [
    // Every built-in capture is generated, so a tag on each would say nothing; a file of your own is the one marked.
    ...CAPTURES.map((c) => ({ value: c.id, label: c.title })),
    ...(capture.madeUp
      ? []
      : [{ value: capture.id, label: capture.fileName ?? "Your file", code: "Your file" }]),
  ];
  const all = capture.packets.length;
  return (
    <div className="pk-toolbar">
      <Select
        label="Capture"
        options={options}
        value={capture.id}
        onValueChange={(v) => v && v !== capture.id && onCapture(v)}
      />
      <TextField
        label="Display filter"
        value={filterText}
        onValueChange={setFilterText}
        placeholder="tcp, port 443, ip.addr==…"
        clearable
        error={filter.ok ? undefined : filter.error}
        className="pk-filter"
      />
      {/* What the filter leaves, beside it. A filter that doesn't parse filters nothing: the count says so. Where
          the capture came from is the picker's to say (a file of your own is tagged), and the dissection's. */}
      <div className="pk-about">
        <span className="pk-count" aria-live="polite">
          {shown === all ? `${count(all)} packets` : `${count(shown)} of ${count(all)} packets`}
          {filter.ok ? (
            <span className="pk-format"> · {capture.format}</span>
          ) : (
            " · filter not applied"
          )}
        </span>
        <OpenButton file={file} />
      </div>
    </div>
  );
}
