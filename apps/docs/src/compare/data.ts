import data from "./results.json";

const median = (samples: number[]) =>
  [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)]!;
const kib = (bytes: number) => (bytes / 1024).toFixed(1);

export const metrics = [
  { key: "total", label: "Download", unit: "KiB", caption: "Added JavaScript and CSS after gzip" },
  {
    key: "time",
    label: "Resize",
    unit: "ms",
    caption: "Median main-thread task time for six window changes",
  },
  {
    key: "nodes",
    label: "Elements",
    unit: "",
    caption: "Median number of elements inside the app root",
  },
] as const;

export function rowsFor(id?: string) {
  return data.results
    .filter((r) => !id || r.id === id || r.id === "jali")
    .map((r) => ({
      id: r.id,
      label: r.package + " " + r.version,
      js: kib(r.jsBytes),
      css: kib(r.cssBytes),
      total: kib(r.jsBytes + r.cssBytes),
      time: median(r.resizeMs).toFixed(1),
      nodes: String(median(r.elements)),
      range: Math.min(...r.resizeMs).toFixed(1) + "–" + Math.max(...r.resizeMs).toFixed(1),
    }));
}

export const headers = [
  "Package",
  "JS (KiB)",
  "CSS (KiB)",
  "Total (KiB)",
  "Resize (ms)",
  "Range (ms)",
  "Elements",
];
export function cells(id?: string) {
  return rowsFor(id).map((r) => [r.label, r.js, r.css, r.total, r.time, r.range, r.nodes]);
}

export function resultsMarkdown(id?: string) {
  return [headers, headers.map(() => "---"), ...cells(id)]
    .map((row) => "| " + row.join(" | ") + " |")
    .join("\n");
}
