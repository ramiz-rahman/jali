/**
 * The toasts, drawn by Sonner outside the workspace: Jali's own (a closed pane offers Undo), the app's (`notify`),
 * and the one that says the audio didn't load.
 */
import { useEffect } from "react";
import { JaliToaster, toast, useJaliToasts } from "@jali-examples/shared/kit/toasts";
import type { Engine } from "../audio/engine";
import { useServices } from "../services";

/** The toasts' gap from what stands along the bottom edge (`--bottom-edge`, shell.css), and from the right edge. */
const GAP = 12;

export function Toasts() {
  const { engine } = useServices();
  useJaliToasts();
  useAudioErrorToast(engine);
  return (
    <JaliToaster
      position="bottom-right"
      offset={{ bottom: `calc(var(--bottom-edge) + ${GAP}px)`, right: GAP }}
    />
  );
}

/** Audio that did not load: say which session and track, once a session, and offer the one thing that helps. */
function useAudioErrorToast(engine: Engine) {
  useEffect(() => {
    let told: string | undefined;
    return engine.subscribe(() => {
      const t = engine.get();
      if (t.status !== "error") return void (told = undefined);
      if (told === t.session) return;
      told = t.session;
      toast.error(`The audio for “${engine.sessionData().title}” didn't load`, {
        description: `${t.missing ?? "A track"} did not arrive. Check the connection, then try again.`,
        duration: Infinity,
        action: { label: "Try again", onClick: () => engine.load(t.session) },
      });
    });
  }, [engine]);
}
