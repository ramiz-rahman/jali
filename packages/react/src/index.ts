/**
 * @jali/react's public surface: what `jali-layout/react` re-exports (packages/jali/src/react.ts lists it name by name).
 * Components and hooks for a Jali instance, with Jali's own icons (`<JaliRoot icons>` replaces any). Styles come from
 * `jali-layout/styles.css`. internal.ts adds what the published package needs beyond this (the features).
 */

// ---------- start here ----------
export { JaliRoot, JaliView, type JaliRootProps } from "./JaliRoot";
export {
  definePane,
  type Pane,
  type PaneProps,
  type PaneOptionsReact,
  type PaneKindDef,
  type MissingProps,
  type Page,
  type PageView,
} from "./define";
export { definePage } from "./page/define";

// ---------- inside a pane ----------
export {
  usePane,
  usePaused,
  useActivity,
  useUnsaved,
  useCommands,
  useTitle,
  usePaneAttributes,
  useHeaderActions,
  useLauncher,
  type LauncherSources,
} from "./pane/hooks";
export { PaneHeaderActions } from "./pane/PaneHeaderActions";
// Declaring a kind's params: `params: { id: Number, tab: optional(String), autorun: appOnly(Boolean) }` (from @jali/core).
export { optional, oneOf, appOnly } from "@jali/core/adapter";
export { usePaneState, type PaneStateOptions } from "./pane/usePaneState";
export { PaneLink, type PaneLinkProps } from "./pane/PaneLink";

// ---------- the instance in React ----------
export { useCreateJali } from "./state/useCreateJali";
export {
  useJali,
  useJaliState,
  useJaliModel,
  useJaliEvent,
  useJaliTheme,
  useIsShown,
  useFollowers,
  useJaliShortcut,
} from "./state/hooks";
// Server rendering: Jali measures its box, so a page a server renders mounts it in the browser.
export { useHydrated } from "./state/ssr";
export { ClientOnly } from "./ui/ClientOnly";
// Framework-free, from @jali/core, here too for an app's own keys.
export { keyBelongsToContent } from "@jali/core/adapter";

// ---------- chrome of your own, inside <JaliRoot> around <JaliView /> ----------
// The dialogs, the live region and the panes themselves are the root's: every way of using Jali gets them.
export { PageBar } from "./page/PageBar";
export { Shelf } from "./shelf/Shelf";
export { KindIcon } from "./pane/icons";
export { Activity } from "./pane/Activity";
export { IconButton, type IconButtonProps } from "./ui/IconButton";
export { Menu, type MenuProps, type MenuAt } from "./a11y/Menu";
export { JaliToasts, type JaliToastsProps } from "./ui/JaliToasts";

// ---------- icons ----------
export type { JaliIcon, JaliIconName, JaliIconProps, JaliIcons } from "./icons/types";
export type { ActivityMarkProps, JaliParts } from "./ui/parts";
