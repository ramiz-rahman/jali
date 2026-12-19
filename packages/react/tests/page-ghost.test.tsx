import { besidePreview, storeOf } from "@jali/core/adapter";
import { Ghost } from "../src/page/Ghost";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, column, pane } from "@jali/core";
import { JaliRoot, PageBar, definePage, definePane } from "@jali/react";
import { defaultFeatures, urlSync } from "./features";

afterEach(cleanup);

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: () => null,
});
const Icon = () => null;
const page = definePage({
  id: "visit",
  name: "Visit",
  itemNoun: "visit",
  home: "summary",
  roles: [
    { id: "summary", label: "Summary", priority: "primary", icon: Icon },
    { id: "other", label: "Other", priority: "primary", icon: Icon },
  ],
  firstItem: 1,
  bind: (item: number) => ({ summary: note({ id: item }), other: note({ id: item + 1 }) }),
  build: (item: number) =>
    column(
      pane(note({ id: item }), { id: "summary", role: "summary" }),
      pane(note({ id: item + 1 }), { id: "other", role: "other" }),
    ),
  Header: () => <PageBar />,
});

describe("page preview", () => {
  it("tracks the placement of a view beside the current one through resizes", () => {
    const jali = createJali({
      panes: [note],
      page,
      features: [...defaultFeatures(), urlSync({ location: memoryLocation() })],
      storage: memoryStorage(),
      size: { width: 1200, height: 800 },
      moveFocus: false,
    });
    jali.page.open();
    const store = storeOf(jali);
    const { container } = render(
      <JaliRoot jali={jali}>
        <Ghost role="other" />
      </JaliRoot>,
    );
    for (const width of [1400, 1800, 1600]) {
      act(() => {
        store.measure({ area: { width, height: 800 }, dir: "ltr", hinge: undefined });
      });
      const expected = besidePreview(store.snapshot(), "other")!.incoming;
      const ghost = container.querySelector<HTMLElement>('[data-ghost="other"]')!;
      expect(ghost.style.width).toBe(expected.width + "px");
      expect(ghost.style.left).toBe(expected.x + "px");
    }
  });
});
