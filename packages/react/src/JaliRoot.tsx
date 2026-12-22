/**
 * The component an app starts with. `<JaliRoot jali>` renders the instance, the dialogs every instance has (⌘K,
 * settings, "Add to tabs of…", "Discard unsaved changes?") and the live region, and starts the instance's keys,
 * Back and Forward, theme and saving while it is mounted.
 *
 *   <JaliRoot jali={jali} />
 *
 * To put your own chrome around the panes, pass children and place `<JaliView />` among them:
 *
 *   <JaliRoot jali={jali} className="app">
 *     <MyTopBar />
 *     <JaliView />
 *   </JaliRoot>
 *
 * Two things are the host's to render: the shelf (`<Shelf />`, tucked panes as chips, usually in a status
 * line) and toasts (`useJaliEvent("toast", …)`; closes and tucks offer Undo). Put a toaster in `overlays`.
 *
 * Icons: Jali's own (`defaultIcons`), with the host's `icons` over them by name.
 */
import type { Jali } from "@jali/core";
import {
  useEffect,
  useSyncExternalStore,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { fullscreenElementOf, spacingVars, storeOf, devMessage } from "@jali/core/adapter";
import { Announcer } from "./root/Announcer";
import { Dialogs } from "./root/Dialogs";
import { useHeadingLabel } from "./root/useHeadingLabel";
import { IconsProvider } from "./icons/context";
import { useIcons } from "./icons/useIcons";
import type { JaliIcons } from "./icons/types";
import { Guard } from "./ui/Guard";
import { InstanceScope, StoreProvider, useStore } from "./state/context";
import { useJaliTheme } from "./state/hooks";
import { shallow, useKept, useUi } from "./state/select";
import { PartsContext, type JaliParts } from "./ui/parts";
import { partOf } from "./features/feature-parts";
import { Panes } from "./workspace/Panes";
import { PAGE_PARTS } from "./page/contract";
import { listen, ownStyle } from "./dom/attrs";
import { overlaysDomId } from "./a11y/ModalDialog";
import { LabelContext } from "./a11y/landmark";
import { useIsomorphicLayoutEffect } from "./layout-effect";

// Development checks test the literal, so a production build drops them and their messages (dev.ts).
declare const process: { env: { NODE_ENV?: string } };

export interface JaliRootProps extends HTMLAttributes<HTMLDivElement> {
  jali: Jali;
  /** What goes inside the instance's root. Default: `<JaliView />`. */
  children?: ReactNode;
  /** Rendered after the root, inside the provider: things that must sit outside the instance, such as a toaster
   *  (focus is never pulled back from outside the root). Inert, like the instance, while one of Jali's dialogs is
   *  open; they sit in an element of their own (`data-jali-overlays`, `display: contents`) for that. It takes the
   *  root's `data-theme` and `--jali-*` tokens, and is inside the pane that is the browser's full screen while one is. */
  overlays?: ReactNode;
  /** Your own fieldsets, shown at the end of the settings panel (`<fieldset><legend>…</legend>…</fieldset>`), when
   *  the instance has one (the `settings()` feature). */
  settingsExtra?: ReactNode;
  /** Your own icons for any of Jali's, by name (`{ close: MyClose }`); the rest stay Jali's own. One that throws
   *  draws Jali's own instead. */
  icons?: Partial<JaliIcons>;
  /** Parts of Jali's you draw yourself, in its place: `{ activity: MyMark }` draws each pane's activity mark (after its
   *  title, in its tab, the switcher and menus, and on the shelf). Jali's own `data-activity` attributes and
   *  status tokens (`--jali-working`, `--jali-failed`, ...) restyle its own mark without one. */
  parts?: JaliParts;
  /** A throw in your code inside the root (its children, `settingsExtra`) or in Jali's own parts: the instance shows
   *  "… could not be shown" with Retry in place of what failed, your app around it stays, and this hears the error.
   *  A pane's own failures go to `createJali({ onPaneError })`. */
  onError?: (error: unknown) => void;
  /** The instance's name, over `createJali({ label })`, read at every render (so it can follow a locale). It names
   *  the instance's landmark, and each landmark inside it carries it ("Order 7, Orders"). Not set on the root. */
  "aria-label"?: string;
  /** The id of a visible heading that names the instance, as APG prefers; the landmarks inside carry its text. */
  "aria-labelledby"?: string;
}

export function JaliRoot({ jali, icons, parts, ...props }: JaliRootProps) {
  return (
    <JaliProvider jali={jali} icons={icons} parts={parts}>
      <Root {...props} />
    </JaliProvider>
  );
}

/**
 * The root's own elements, inside the provider. The provider alone scopes the instance's DOM ids (useDomScope), before
 * this renders and reads them (the overlays' id): one scope per mount, so StrictMode's remount never moves it.
 */
function Root({
  children = <JaliView />,
  overlays,
  settingsExtra,
  onError,
  "aria-label": label,
  "aria-labelledby": by,
  "data-theme": theme,
  ...rest
}: Omit<JaliRootProps, "jali" | "icons" | "parts"> & { "data-theme"?: string }) {
  const store = useStore();
  useEffect(() => store.start(), [store]);
  useIsomorphicLayoutEffect(() => {
    ownStyle(store.dom.root());
    ownStyle(store.dom.layer());
  }, [store]);
  const host = useFullScreenPane(store);
  const inside = (layer: ReactNode) => (host ? createPortal(layer, host) : layer);
  // The spacing the layout measures with, as --jali-gap and --jali-inset, so styles that read them agree with it.
  // After the host's style: geometry was measured with them, so a style can't make the CSS disagree.
  const spacing = spacingVars(store.env.spacing) as CSSProperties;
  // What the root's scope gives its panes, the dialog layer and the overlays get too (they render outside it): its
  // direction, the host's data-theme and its --jali-* tokens.
  const dir = store.env.dir ?? rest.dir;
  const tokens = Object.fromEntries(
    Object.entries(rest.style ?? {}).filter(([k]) => k.startsWith("--jali-")),
  ) as CSSProperties;
  // The name the landmarks inside carry: the host's, or its heading's text.
  const named = useHeadingLabel(label, by);
  return (
    <LabelContext.Provider value={named}>
      <div
        {...rest}
        data-theme={theme}
        style={{ ...rest.style, ...spacing }}
        dir={dir}
        data-jali=""
        ref={store.dom.attach}
      >
        {/* A render prop the boundary calls, not a component. */}
        {/* oxlint-disable-next-line react/no-unstable-nested-components */}
        <Guard onError={onError} fallback={(retry) => <Failed retry={retry} />}>
          {children}
        </Guard>
      </div>
      {/* The dialogs render outside the root but are this instance's: keys pressed in them count as its own. While a
          pane is the browser's full-screen element, they render inside it, the only part of the page on screen. */}
      {inside(
        <div
          data-jali-layer=""
          dir={dir}
          data-theme={theme}
          ref={store.dom.attachLayer}
          style={{ ...tokens, ...spacing, display: "contents" }}
        >
          <Guard onError={onError}>
            <InstanceScope>
              <Announcer />
              <Dialogs
                onError={onError}
                settingsExtra={<Guard onError={onError}>{settingsExtra}</Guard>}
              />
            </InstanceScope>
          </Guard>
        </div>,
      )}
      {store.env.pageTheme === false || theme !== undefined ? null : <ThemeOnRoot layer={host} />}
      {/* The host's toaster, beside the layer and like it: in the full-screen pane while there is one, else no toast
          would be on screen. */}
      {overlays == null
        ? null
        : inside(
            <div
              ref={ownStyle}
              data-jali-overlays=""
              id={overlaysDomId(store.dom.id)}
              dir={dir}
              data-theme={theme}
              style={{ ...tokens, display: "contents" }}
            >
              {overlays}
            </div>,
          )}
    </LabelContext.Provider>
  );
}

/** In place of the root's children when something in them threw: the instance's name, could not be shown, Retry. */
function Failed({ retry }: { retry: () => void }) {
  const store = useStore();
  const t = store.messages.pane;
  return (
    <div className="jali-pane-failed" role="alert">
      <strong>{t.failed(store.env.label ?? store.env.name ?? store.messages.panes.label)}</strong>
      <div className="jali-pane-failed-actions">
        <button type="button" className="jali-text-btn is-primary" onClick={retry}>
          {t.retry}
        </button>
      </div>
    </div>
  );
}

/**
 * The resolved theme on the root and the layer too, as on <html>, for styles scoped to the instance. Not with
 * pageTheme: false, where the page's own scopes decide (a data-theme here would become one of them), nor over a
 * data-theme the app gave the root. Written after mount, as on <html>, so a server render never disagrees with it.
 */
function ThemeOnRoot({ layer }: { layer: unknown }) {
  const store = useStore();
  const theme = useJaliTheme();
  useEffect(() => {
    const els = [store.dom.root(), store.dom.layer()].filter((el) => el instanceof Element);
    for (const el of els) el.setAttribute("data-theme", theme);
    return () => {
      for (const el of els) el.removeAttribute("data-theme");
    };
  }, [store, theme, layer]);
  return null;
}

/** Provides an instance and its icons to the hooks and parts below it: `<JaliRoot>`'s, internal (react-opus REACT-12). */
export function JaliProvider({
  jali,
  icons,
  parts,
  children,
}: {
  jali: Jali;
  icons?: Partial<JaliIcons> | undefined;
  parts?: JaliParts | undefined;
  children?: ReactNode;
}) {
  return (
    <StoreProvider store={storeOf(jali)}>
      <IconsProvider icons={useIcons(icons)}>
        <PartsContext.Provider value={useKept(parts ?? NO_PARTS, shallow)}>
          {children}
        </PartsContext.Provider>
      </IconsProvider>
    </StoreProvider>
  );
}

const NO_PARTS: JaliParts = {};

const onFullScreen = (l: () => void) => listen(document, "fullscreenchange", l);

/** This instance's pane that is the browser's full-screen element, if one is. */
function useFullScreenPane(store: ReturnType<typeof storeOf>): HTMLElement | null {
  return useSyncExternalStore(
    onFullScreen,
    () => {
      const el = fullscreenElementOf(store.dom.root());
      return el instanceof HTMLElement && el.id.startsWith(`${store.dom.id}-pane-`) ? el : null;
    },
    () => null,
  );
}

/** The panes, or the curated page (its rail, header and tabs around them) while one is open. */
export function JaliView() {
  const store = useStore();
  const open = useUi((s) => !!s.page);
  const definition = store.env.page;
  const Page = definition?.[PAGE_PARTS]?.View;
  const Docks = partOf(store.env, "docks");
  useEffect(() => {
    try {
      if (process.env.NODE_ENV !== "production" && definition && !Page)
        console.error(
          devMessage(
            "J101",
            "this page has no parts to render it, so <JaliView> shows bare panes. Make it with definePage from jali-layout/page",
          ),
        );
    } catch {
      /* no `process`: production */
    }
  }, [definition, Page]);
  const content = open && Page ? <Page /> : <Panes />;
  return <InstanceScope>{Docks ? <Docks>{content}</Docks> : content}</InstanceScope>;
}
