/**
 * The workspace: the pane kinds, the layouts to start from (presets), and the app's own commands in ⌘K.
 * `createNetrunnerJali` takes Jali's usual options, so a test can give it a memory address, memory storage and a
 * fixed size (workspace.test.ts).
 */
import { createJali, type Jali, type JaliOptions } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { makerCommand } from "@jali-examples/shared/maker/maker";
import { themeCommand } from "@jali-examples/shared/theme";
import { kinds } from "./kinds";
import { presets } from "./presets";
import { effectCommands } from "./commands";

type Options = Pick<
  JaliOptions,
  "features" | "storage" | "size" | "moveFocus" | "preset" | "keyboard"
>;

export function createNetrunnerJali(options: Options = {}): Jali {
  return createJali({
    panes: kinds,
    presets,
    commands: [themeCommand("netrunner.theme"), ...effectCommands, makerCommand],
    name: "Netrunner",
    // The name the app had before it was Netrunner (28 Nov 2026): kept, so a visitor's layouts and settings survive.
    storage: "handshake",
    // Dark first: until the person picks a theme, a lab is dark.
    settings: { theme: "dark" },
    ...options,
    features: [...defaultFeatures(), ...(options.features ?? [])],
  });
}
