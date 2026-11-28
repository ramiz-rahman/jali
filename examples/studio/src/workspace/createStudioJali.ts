/**
 * The workspace: the pane kinds, the layouts (presets), the launcher, and the app's own commands in ⌘K.
 * `startStudio` takes the app's services and Jali's usual options, so a test starts the workspace as the app does, with
 * a memory address, memory storage and a fixed size (workspace.test.ts).
 *
 * Space: every audio tool plays and pauses with it. Jali binds no single keys (they belong to the focused content),
 * so nothing of Jali's needs moving; the app takes Space itself (shell/keys.ts) and names it in `keyboard.reserved`, so a
 * later Jali binding on Space would be refused at start-up rather than fight the transport.
 */
import { createJali, type Jali, type JaliOptions } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { clip } from "../panes/clip";
import { credits } from "../panes/credits";
import { launcher } from "../panes/launcher";
import { library } from "../panes/library";
import { markers } from "../panes/markers";
import { mixer } from "../panes/mixer";
import { sessionInLayout, workOn } from "../panes/shared/links";
import { timeline } from "../panes/timeline";
import { transcript } from "../panes/transcript";
import type { Services } from "../services";
import { loadSession } from "../sessions/load";
import { studioCommands } from "./commands";
import { layoutsFollowTransport } from "./followTransport";
import { presets } from "./presets";

export const kinds = [library, transcript, timeline, mixer, markers, clip, credits];

type Options = Pick<
  JaliOptions,
  "features" | "storage" | "size" | "moveFocus" | "preset" | "keyboard"
>;

function createStudioJali(services: Services, options: Options = {}): Jali {
  const jali = createJali({
    panes: kinds,
    launcher,
    // Each layout comes back as the person left it; Reset builds its design again.
    presets: presets.map((p) => ({ ...p, saved: () => services.layouts.get(p.id) })),
    commands: studioCommands(services),
    name: "Studio",
    // Header shortcuts: Maximise and Close. Tuck, Full screen and Pop out are in the pane's ⋯ menu (and ⌘K), so a
    // header carries two keys and the pane's name stays its strongest mark.
    buttons: (defaults) => defaults.filter((b) => b !== "tuck"),
    storage: "studio",
    phone: { stack: true },
    ...options,
    // Jali's usual features; a test's own (its address in memory) take their places.
    features: [...defaultFeatures(), ...(options.features ?? [])],
    keyboard: {
      ...options.keyboard,
      // Bound like Jali's own commands: ⌘K then ⌘P plays, ⌘K then ⌘J goes to a segment.
      keymap: { "studio.play": "Mod+K Mod+P", "studio.segment": "Mod+K Mod+J" },
      // Space is the transport's (shell/keys.ts). Jali binds nothing to it; this keeps it that way.
      reserved: ["Space"],
    },
  });
  services.layouts.track(jali);
  layoutsFollowTransport(jali, services.engine);
  return jali;
}

/**
 * The workspace as the app starts it: made, then working on the session the layout shows (a link, a reload). Its
 * data loads first if the transport isn't on it already, and then the transport loads its audio; the library works on
 * it too, whatever row its cursor kept from the last visit: the session being worked on is the transport's
 * (followTransport.ts).
 */
export async function startStudio(services: Services, options: Options = {}): Promise<Jali> {
  const jali = createStudioJali(services, options);
  const { engine } = services;
  const shown = sessionInLayout(jali);
  if (shown && shown !== engine.get().session) await loadSession(shown).catch(() => undefined);
  workOn(jali, engine, shown ?? engine.get().session);
  return jali;
}
