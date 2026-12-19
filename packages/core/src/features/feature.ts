/**
 * Features: what an app passes to `createJali({ features })` to turn a part of Jali on (`urlSync()`, `palette()`,
 * `rename({ run })`). A feature is a value, made by its own module (`jali-layout/url`, `jali-layout/palette`, …), so its code reaches
 * an app only through that import: an app that never imports `jali-layout/palette` ships no palette, words included.
 *
 * What a feature can bring, and nothing else (internal: adapters read it, apps never write one):
 *
 *  - `words`: its English, merged over the instance's own before the app's `messages`;
 *  - `address`: the address, which reads links and writes them (one feature only: `urlSync`);
 *  - `boot` and `start`: work before the first render, and listeners for the page's lifetime (returning their stop);
 *  - `env`: options it sets on the instance (`rename`'s `{ can, run }`);
 *  - `services`: what the core itself calls, each a named, typed field (Pop out's window);
 *  - `parts`: what the framework adapter renders for it (React's palette, settings panel, rename field), by name. The
 *    core never reads them: the adapter that made them reads them through its own typed map (`partsReader`).
 *
 * The central tables keep step names, arguments, command ids and ordering. A feature can supply the implementation
 * of a step as a service. Without that feature, the step refuses with `"unavailable"` and its command is omitted.
 */
import type { Env } from "../env";
import type { LayoutInput } from "../layout/build";
import type { StoragePort } from "../ports";
import type { MessageOverrides } from "../state/messages";
import type { JaliStore } from "../state/store";
import type { UrlSync } from "../url/sync";
import type { Rename } from "../actions/rename";
import type { DocksEngine } from "../docks/types";
import type { PopOutWindow } from "./pop-out";

/** The features Jali ships, by id. */
export type FeatureId =
  | "urlSync"
  | "persistLayout"
  | "palette"
  | "settings"
  | "chooser"
  | "rename"
  | "floats"
  | "popOut"
  | "pressed"
  | "docks";

/** A feature: made by its module (`urlSync()`, `palette()`), passed in `createJali({ features })`. */
export interface Feature {
  readonly id: FeatureId;
  readonly words?: MessageOverrides;
  /** The address port, from the instance's storage (`urlSync`). Undefined: no address here (a server). */
  readonly address?: (storage: StoragePort) => UrlSync | undefined;
  readonly boot?: (store: JaliStore) => void;
  readonly start?: (store: JaliStore) => () => void;
  readonly env?: { readonly rename?: Rename };
  readonly services?: FeatureServices;
  readonly parts?: AdapterParts | undefined;
}

/** What features give the core itself, by name: each typed, so the core calls a service it knows the shape of. */
export interface FeatureServices {
  readonly positionFloats?: (
    layout: import("../layout/types").Layout,
    view: import("../layout/types").ViewState,
    ctx: import("../layout/types").LayoutContext,
    boxes: import("../layout/types").ResolvedLayout,
  ) => void;
  /** Restore a free layout from a link, including the app's private parameters. */
  readonly arrive?: { run: typeof import("../url/arrive").arrive };
  /** Open the chooser on an app's items. */
  readonly choose?: { run: typeof import("../actions/choose").choose };
  /** Offer other visible panes and stacks as tab destinations. */
  readonly openMergeChooser?: typeof import("../actions/merge-targets").openMergeChooser;
  /** Pop out's window (`popOut()`): "Pop out pane" asks it whether it can, and opens and closes it. */
  readonly popOutWindow?: PopOutWindow;
  /** Local layout persistence (`persistLayout()`): the saved layout for a preset, if any. */
  readonly savedLayout?: (env: Env, presetId: string) => LayoutInput | undefined;
  /** Docks (`docks()`): app-lifetime panes at the workspace's edges. */
  readonly docks?: DocksEngine;
  /** In-place rename (`rename()`): start and finish renaming a pane. */
  readonly startRename?: typeof import("../actions/rename").startRename;
  readonly endRename?: { run: typeof import("../actions/rename").endRename };
}

/** What a feature's adapter renders for it, by name. Opaque to the core; an adapter reads its own through
 *  `partsReader<ItsParts>()`. */
export type AdapterParts = Readonly<Record<string, unknown>>;

/** The feature `id` of an instance, if it has it. */
const featureOf = (env: Pick<Env, "features">, id: FeatureId): Feature | undefined =>
  env.features?.find((f) => f.id === id);

/** Whether the instance has the feature `id`: a step or a command of a feature is there only with it. */
export const hasFeature = (env: Pick<Env, "features">, id: FeatureId): boolean =>
  !!featureOf(env, id);

/** A service a feature gives the core (`serviceOf(env, "popOutWindow")`), if the instance has it. */
export const serviceOf = <K extends keyof FeatureServices>(
  env: Pick<Env, "features">,
  name: K,
): FeatureServices[K] | undefined => {
  for (const f of env.features ?? []) if (f.services?.[name]) return f.services[name];
  return undefined;
};

/**
 * How an adapter reads the parts it gave its features: `partsReader<ReactParts>()` gives `(env, "palette")`, typed by
 * the adapter's own map of names to parts. The map is the adapter's promise about what it put in `parts`; the core
 * keeps them as they were given.
 */
export const partsReader =
  <M extends object>() =>
  <K extends keyof M & string>(env: Pick<Env, "features">, name: K): M[K] | undefined => {
    for (const f of env.features ?? [])
      if (f.parts && Object.hasOwn(f.parts, name)) return f.parts[name] as M[K];
    return undefined;
  };
