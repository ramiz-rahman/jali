/**
 * What the published `jali-layout` package (packages/jali) re-exports from this instance package, beyond its index: each
 * feature with its parts, `defaultFeatures`, and the pieces `jali-layout/react` lists one by one. Not for apps.
 */
export * from "./index";
export { definePage } from "./page/define";
export { type Page, type PageView } from "./define";
export { chooser, palette, settings } from "./features/dialogs";
export { rename } from "./features/rename";
export { floats } from "./features/floats";
export { popOut } from "./features/pop-out";
export { pressed } from "./features/pressed";
export {
  dock,
  docks,
  useDock,
  type DockDefinition,
  type DockEdge,
  type DockEvent,
  type DockOptions,
  type DockBounds,
  type DockPlace,
  type DockSize,
  type DockState,
  type JaliDocks,
} from "./docks/feature";
export { defaultFeatures } from "./features/defaults";
