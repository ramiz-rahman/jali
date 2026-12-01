/**
 * jali-layout/react: `<JaliRoot>`, `definePane`, the hooks and the chrome parts an app places itself. Styles:
 * "jali-layout/styles.css" (Jali's default theme and the panes, in the `jali` cascade layer), "jali-layout/tailwind.css" to take
 * the app's Tailwind theme. A curated page is `jali-layout/page`.
 */
export { JaliRoot, JaliView, type JaliRootProps } from "@jali/react/internal";
export {
  definePane,
  type Pane,
  type PaneProps,
  type PaneOptionsReact,
  type PaneKindDef,
  type MissingProps,
} from "@jali/react/internal";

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
  PaneHeaderActions,
  useLauncher,
  type LauncherSources,
} from "@jali/react/internal";
export { usePaneState, type PaneStateOptions } from "@jali/react/internal";
export { PaneLink, type PaneLinkProps } from "@jali/react/internal";

// ---------- the instance in React ----------
export { useCreateJali } from "@jali/react/internal";
export {
  useJali,
  useJaliState,
  useJaliModel,
  useJaliEvent,
  useJaliTheme,
  useIsShown,
  useFollowers,
} from "@jali/react/internal";
export { useJaliShortcut } from "@jali/react/internal";
export { useHydrated, ClientOnly } from "@jali/react/internal";

// ---------- chrome of your own, inside <JaliRoot> around <JaliView /> ----------
export { PageBar } from "@jali/react/internal";
export { Shelf } from "@jali/react/internal";
export { KindIcon } from "@jali/react/internal";
export { Activity } from "@jali/react/internal";
export { IconButton, type IconButtonProps } from "@jali/react/internal";
export { Menu, type MenuProps, type MenuAt } from "@jali/react/internal";
export { JaliToasts, type JaliToastsProps } from "@jali/react/internal";

// ---------- icons ----------
export type { JaliIcon, JaliIconName, JaliIconProps, JaliIcons } from "@jali/react/internal";
export type { ActivityMarkProps, JaliParts } from "@jali/react/internal";
