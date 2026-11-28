/** One line to run, as the Scans pane and a lesson's "Try it" show it: a prompt, the command, and a key that copies it. */
import { useEffect, useRef, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { copyText } from "#src/vendor/cyberspec/lib/clipboard.ts";
import { haptic } from "#src/vendor/cyberspec/lib/haptics.ts";
import { sfx } from "#src/vendor/cyberspec/lib/sound.ts";
import type { Os } from "#src/scans/commands.ts";

/** The copy key in each state: its tone, its icon, its word, and what a screen reader hears before the command. */
const KEY = {
  idle: { tone: "secondary", Icon: Copy, word: "Copy", said: "Copy" },
  copied: { tone: "signal", Icon: Check, word: "Copied", said: "Copied" },
  failed: { tone: "flag", Icon: X, word: "Failed", said: "Copy failed" },
} as const;

/** One line to run: a prompt, the command, and a key that copies it. */
export function CommandLine({ command, os }: { command: string; os: Os }) {
  const [state, setState] = useState<keyof typeof KEY>("idle");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    window.clearTimeout(timer.current);
    try {
      await copyText(command);
      setState("copied");
      sfx("success");
      haptic("success");
    } catch {
      setState("failed");
      sfx("deny");
      haptic("error");
    }
    timer.current = window.setTimeout(() => setState("idle"), 1800);
  };

  const copyKey = KEY[state];
  return (
    <div className="cmd-line" data-state={state} data-frame="br">
      <code className="cmd-line-text">
        <span className="cmd-line-prompt" aria-hidden>
          {os === "windows" ? ">" : "$"}
        </span>
        {command}
      </code>
      <Button
        size="sm"
        tone={copyKey.tone}
        data-sfx="none"
        onClick={copy}
        className="cmd-line-copy"
      >
        <copyKey.Icon aria-hidden />
        <span className="cmd-line-copy-word" aria-hidden>
          {copyKey.word}
        </span>
        <span data-sr-only>
          {copyKey.said}: {command}
        </span>
      </Button>
    </div>
  );
}
