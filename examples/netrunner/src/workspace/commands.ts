/**
 * Motion and sound, in ⌘K. CyberSpec's effects level: full (text decodes in, glitches), calm (things move, nothing
 * scrambles) or off (nothing moves); until someone picks one it follows the system's reduced-motion setting. And
 * CyberSpec's interface sounds, off until someone turns them on. CyberSpec remembers both in this browser.
 */
import type { Command } from "jali-layout";
import { fxLevel, setFxLevel, type FxLevel } from "#src/vendor/cyberspec/lib/fx.ts";
import { setSoundEnabled, soundEnabled } from "#src/vendor/cyberspec/lib/sound.ts";

const LEVELS: readonly { level: FxLevel; title: string }[] = [
  { level: "full", title: "Effects: full, with decoding text and glitches" },
  { level: "calm", title: "Effects: calm, motion without scrambled text" },
  { level: "off", title: "Effects: off, nothing moves" },
];

export const effectCommands: Command[] = [
  ...LEVELS.map(({ level, title }): Command => ({
    id: `netrunner.effects-${level}`,
    title,
    group: "Settings",
    disabled: () => (fxLevel() === level ? "In use" : false),
    run: () => setFxLevel(level),
  })),
  {
    id: "netrunner.sound-on",
    title: "Turn interface sounds on",
    group: "Settings",
    disabled: () => (soundEnabled() ? "Sounds are on" : false),
    run: () => setSoundEnabled(true),
  },
  {
    id: "netrunner.sound-off",
    title: "Turn interface sounds off",
    group: "Settings",
    disabled: () => (soundEnabled() ? false : "Sounds are off"),
    run: () => setSoundEnabled(false),
  },
];
