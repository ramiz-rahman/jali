/** The public hooks for the instance in React (`jali-layout/react`): each subscribes to exactly what it returns. */
import type {
  AnyJali,
  JaliEvent,
  JaliEvents,
  JaliModel,
  JaliState,
  NodeId,
  RefsOf,
  RegisteredJali,
  Theme,
} from "@jali/core";
import { resolveTheme } from "@jali/core/adapter";
import { useEffect, useRef } from "react";
import { useStore } from "./context";
import { shallow, useSelected, useUi, whole } from "./select";
import { useKeymap } from "./ssr";

/**
 * The instance: its actions (`useJali().actions.openBeside(pane, ref)`), events, layout, keymap and kinds. Typed as
 * the app's instance once it is registered (`Register`), or as `J` when given.
 */
export const useJali = <J extends AnyJali = RegisteredJali>(): J => useStore().jali as unknown as J;

/**
 * Part of the instance's state, re-rendering only when it changes: `useJaliState((s) => s.view.focused)`. A selector
 * may return a new object or array; give your own `isEqual` (one that compares its values) to re-render only when what it picked changed.
 */
export function useJaliState<T, J extends AnyJali = RegisteredJali>(
  select: (s: ReturnType<J["get"]>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  const { subscribe, jali } = useStore();
  return useSelected(subscribe, jali.get, select as (s: JaliState) => T, isEqual);
}

/**
 * The layout as it is on screen: every pane, with its title and where it is. With a selector, only what it picks
 * (`useJaliModel((m) => m.pane(id)?.where)`), re-rendering when that changes by `isEqual` (`Object.is` unless given).
 */
export function useJaliModel<J extends AnyJali = RegisteredJali>(): ReturnType<J["model"]>;
export function useJaliModel<T, J extends AnyJali = RegisteredJali>(
  select: (m: ReturnType<J["model"]>) => T,
  isEqual?: (a: T, b: T) => boolean,
): T;
export function useJaliModel<T>(
  select: (m: JaliModel) => T = whole as (m: JaliModel) => T,
  isEqual?: (a: T, b: T) => boolean,
): T {
  const { subscribe, jali } = useStore();
  return useSelected(subscribe, jali.model, select, isEqual);
}

/**
 * The panes that follow pane `id`'s selection (linked to it, following; not kept, not a plain link), in tree order:
 * what shows what it selects. It re-renders when one of them comes, goes or changes (each pane keeps its object
 * while it is the same).
 */
export function useFollowers<J extends AnyJali = RegisteredJali>(
  id: NodeId | undefined,
): ReturnType<J["model"]>["panes"];
export function useFollowers(id: NodeId | undefined): JaliModel["panes"] {
  return useJaliModel((m) => m.panes.filter((p) => p.linkedTo === id && p.follows), shallow);
}

/** Whether pane `id` is on screen (`jali.model().isShown(id)`), re-rendering only when that changes. */
export function useIsShown(id: NodeId | undefined): boolean {
  return useJaliModel((m) => m.isShown(id));
}

/**
 * Hear one of the instance's events while the component is mounted: `useJaliEvent("open", ({ ref }) => …)`,
 * `useJaliEvent("toast", show)`. It always calls the latest `handler`, so an inline function is fine, and stops
 * listening on unmount.
 */
export function useJaliEvent<E extends JaliEvent, J extends AnyJali = RegisteredJali>(
  event: E,
  handler: (event: JaliEvents<RefsOf<J>>[E]) => void,
): void {
  const store = useStore();
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(
    () => store.on(event, (e) => latest.current(e as JaliEvents<RefsOf<J>>[E])),
    [store, event],
  );
}

/** The theme in use, "light" or "dark": the person's choice, or the system's when they chose "system". */
export const useJaliTheme = (): Theme => useUi((s) => resolveTheme(s.settings.theme, s.systemDark));

/** A command's keys in this instance's keymap, for a tooltip ("⌘K ⌘[" / "Ctrl+K Ctrl+["); "" when unbound. */
export const useJaliShortcut = (id: string) => useKeymap().label(id);
