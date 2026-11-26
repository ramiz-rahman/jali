import type { CSSProperties } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import type { DataLayer } from "../data/types";
import { DataLayerProvider } from "../data/react";
import { TopBar } from "./TopBar";
import { StatusLine } from "./StatusLine";
import { StatsSetting } from "./stats-pref";
import {
  JaliRoot,
  JaliView,
  useJaliTheme,
  useJali,
  useJaliState,
  useJaliEvent,
} from "jali-layout/react";
import type { Jali } from "jali-layout";

export const UNDO_MS = 8000;

const undoKeys = (store: Jali) => {
  const k = store.keymap.label("pane.undo_close");
  return k ? `${k} to undo` : "";
};

/** Shows the store's toasts with Sonner. Undo toasts offer the undo that "Undo last close or tuck" (⌘K ⌘Z) runs. */
function Toasts() {
  const store = useJali();
  const theme = useJaliTheme();
  useJaliEvent("toast", (t) => {
    if (t.error) toast.error(t.title, { description: t.description, duration: 8000 });
    else
      toast(t.title, {
        description: t.undo
          ? [t.description, undoKeys(store)].filter(Boolean).join(" · ")
          : t.description,
        action: t.undo ? { label: "Undo", onClick: () => store.actions.undo() } : undefined,
        duration: UNDO_MS,
      });
  });
  // A curated page keeps its toasts over the queue (bottom-left, narrow), never over a view's content.
  const curated = useJaliState((s) => !!s.page);
  return curated ? (
    <Toaster
      theme={theme}
      position="bottom-left"
      offset={{ bottom: 40, left: 10 }}
      mobileOffset={{ bottom: 40, left: 10 }}
      style={{ "--width": "250px" } as CSSProperties}
      toastOptions={{ className: "toast" }}
    />
  ) : (
    <Toaster
      theme={theme}
      position="bottom-right"
      offset={{ bottom: 40, right: 12 }}
      toastOptions={{ className: "toast" }}
    />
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
