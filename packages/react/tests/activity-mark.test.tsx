/**
 * A pane's activity mark, as an app can restyle or replace it: `data-activity` on the pane, its tab, the switcher's
 * entry and a menu's item; `--jali-activity-*` tokens (styles/pane.css); and `<JaliRoot parts={{ activity }}>` in
 * Jali's place. An error draws no dot: the title says it (its colour, its tooltip), and the mark stays for screen
 * readers.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  createJali,
  memoryLocation,
  memoryStorage,
  pane,
  row,
  tabs,
  type PaneActivity,
} from "@jali/core";
import { JaliRoot, definePane, useActivity, type ActivityMarkProps } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

afterEach(cleanup);

const job = definePane("job", {
  params: { id: Number, state: String },
  title: ({ id }) => `Job ${id}`,
  width: { min: 200 },
  Component: ({ params }) => {
    useActivity(params.state as PaneActivity);
    return <p>job {params.id}</p>;
  },
});

function make(parts?: { activity: (p: ActivityMarkProps) => React.ReactNode }) {
  const jali = createJali({
    panes: [job],
    // One group of tabs, the room jsdom gives (none): the shown pane, "a", is alone, with its tabs in its header.
    layout: row(
      tabs(
        pane(job({ id: 1, state: "error" }), { id: "a" }),
        pane(job({ id: 2, state: "working" }), { id: "b" }),
        pane(job({ id: 3, state: "error" }), { id: "c" }),
      ),
    ),
    features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
    storage: memoryStorage(),
    size: { width: 1200, height: 800 },
    moveFocus: false,
  });
  render(<JaliRoot jali={jali} {...(parts ? { parts } : {})} />);
}
const section = (id: string) => document.querySelector<HTMLElement>(`section[data-pane="${id}"]`)!;
const tab = (id: string) => document.querySelector<HTMLElement>(`[role="tab"][data-tab="${id}"]`)!;

describe("a pane's activity mark", () => {
  it("is data-activity on the pane and on its tab, for an app's styles", () => {
    make();
    expect(section("a").dataset.activity).toBe("error");
    expect(tab("b").dataset.activity).toBe("working");
    expect(tab("c").dataset.activity).toBe("error");
  });

  it("on an error, puts what is wrong in the title's tooltip, and keeps the mark for screen readers", () => {
    make();
    expect(tab("c").title).toBe("Job 3. Error");
    const mark = tab("c").querySelector('.jali-activity[data-activity="error"]')!;
    expect(mark.getAttribute("aria-label")).toBe("Error");
    // A pane on its own: its title's tooltip.
    cleanup();
    render(
      <JaliRoot
        jali={createJali({
          panes: [job],
          layout: pane(job({ id: 4, state: "error" }), { id: "d" }),
          storage: memoryStorage(),
          moveFocus: false,
        })}
      />,
    );
    expect(section("d").dataset.activity).toBe("error");
    expect(section("d").querySelector("h2")!.title).toBe("Error");
  });

  it("is the app's own component where the app gives one", () => {
    make({
      activity: ({ activity, label, shape }) => (
        <i
          className="lamp"
          data-lamp={activity}
          data-shape={shape || undefined}
          aria-label={label}
        />
      ),
    });
    expect(tab("a").querySelector('.lamp[data-lamp="error"]')?.getAttribute("aria-label")).toBe(
      "Error",
    );
    expect(tab("b").querySelector('.lamp[data-lamp="working"]')).not.toBeNull();
    expect(document.querySelector(".jali-activity")).toBeNull();
  });
});
