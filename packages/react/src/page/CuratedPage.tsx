import { useCallback } from "react";
import type { ItemId } from "@jali/core";
import { scoped, useStore } from "../state/context";
import { useUi } from "../state/select";
import { Panes } from "../workspace/Panes";
import { Guard } from "../chrome/Guard";
import { PageTabs } from "./PageTabs";

/** The curated page: the queue at the left; the item's header, its tabs and the panes at the right. */
export const CuratedPage = /* @__PURE__ */ scoped(function CuratedPage() {
  const p = useStore().env.profile!;
  const item = useUi((s) => s.page!.item);
  const store = useStore();
  const showItem = useCallback((item: ItemId) => void store.run("page.showItem", item), [store]);
  return (
    <div className="jali-page">
      {p.Rail && (
        <Guard>
          <p.Rail item={item} showItem={showItem} />
        </Guard>
      )}
      <div className="jali-page-main">
        <Guard>
          <p.Header item={item} />
        </Guard>
        <PageTabs />
        <Panes />
      </div>
    </div>
  );
});
