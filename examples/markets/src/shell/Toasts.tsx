/** Jali's toasts (a closed pane offers Undo), and the app's own (fills, watchlist changes), with Sonner. */
import { useEffect } from "react";
import { JaliToaster, notify, useJaliToasts } from "@jali-examples/shared/kit/toasts";
import { useServices } from "../services";
import * as f from "../ui/format";

export function Toasts() {
  const { trading, market } = useServices();
  useJaliToasts();
  useEffect(
    () =>
      trading.onFill((fill) => {
        const inst = market.instrument(fill.symbol);
        if (!inst) return;
        notify(
          `${f.SIDE[fill.side].past} ${f.size(fill.qty)} ${fill.symbol} at ${f.price(inst, fill.price)}`,
        );
      }),
    [trading, market],
  );
  return <JaliToaster position="bottom-right" offset={{ bottom: 36, right: 12 }} />;
}
