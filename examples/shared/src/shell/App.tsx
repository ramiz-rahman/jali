import type { CSSProperties } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { DataLayer } from "../data/types";
import { DataLayerProvider } from "../data/react";
import { TopBar } from "./TopBar";
import { StatusLine } from "./StatusLine";
import { StatsSetting } from "./stats-pref";
import { JaliRoot, JaliView, useJaliState } from "jali-layout/react";
import type { Jali } from "jali-layout";
import { JaliToaster, useJaliToasts } from "../kit/toasts";

/** Jali's toasts, each kept 8 seconds, an undo toast saying the keys of "Undo last close or tuck" (⌘K ⌘Z) too. */
function Toasts() {
  useJaliToasts({ undoKeys: true, duration: 8000 });
  // A curated page keeps its toasts over the queue (bottom-left, narrow), never over a view's content.
  const curated = useJaliState((s) => !!s.page);
  return curated ? (
    <JaliToaster
      position="bottom-left"
      offset={{ bottom: 40, left: 10 }}
      mobileOffset={{ bottom: 40, left: 10 }}
      style={{ "--width": "250px" } as CSSProperties}
    />
  ) : (
    <JaliToaster position="bottom-right" offset={{ bottom: 40, right: 12 }} />
  );
}

/** What the app's bar says: its name, and on a curated page what one item is called ("application"). */
export interface AppChrome {
  name: string;
  itemNoun?: string;
  /** Where real data comes from, credited in the bar; without it, the bar says the data is made up. */
  credit?: { short: string; long: string; href: string };
}

export function App({ jali, data, chrome }: { jali: Jali; data: DataLayer; chrome: AppChrome }) {
  return (
    <QueryClientProvider client={data.queryClient}>
      <DataLayerProvider value={data}>
        <JaliRoot
          jali={jali}
          className="app"
          overlays={<Toasts />}
          settingsExtra={<StatsSetting />}
        >
          <TopBar {...chrome} />
          <JaliView />
          <StatusLine />
        </JaliRoot>
      </DataLayerProvider>
    </QueryClientProvider>
  );
}
