/** The "In the lab" card at the top of a step: what the step puts in the lab, and whether the lab shows it. */
import type { Jali, ObjectRef } from "jali-layout";
import { useJali } from "jali-layout/react";
import { Crosshair } from "lucide-react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Reticle } from "#src/vendor/cyberspec/components/ui/reticle.tsx";
import type { Resolved } from "#src/course/refs.ts";
import { captureTitle } from "#src/packets/captures.ts";
import { kindRules } from "../kind-rules";
import type { Lab } from "../lab";
import { packetOf } from "../refs";

/**
 * What this step puts in the lab, at the top of the step, where it is read first. Locked on while a pane beside the
 * lesson shows it; when none does (the lesson is alone or maximized), the way to put it there.
 */
export function LabLink({ resolved, lab }: { resolved: Resolved; lab: Lab }) {
  const jali = useJali();
  if (!resolved.ok) {
    return (
      <Alert tone="warning" title="This step’s evidence is not available">
        {resolved.why} The lesson still reads on its own.
      </Alert>
    );
  }
  const on = lab.showing(resolved.ref);
  return (
    <aside className="lesson-lab" aria-label="In the lab" data-on={on ? "" : undefined}>
      <Reticle active={on}>
        <span className="lesson-lab-frame">
          <Crosshair className="lesson-lab-icon" aria-hidden size={16} strokeWidth={1.75} />
          <span className="lesson-lab-text">
            <span className="lesson-lab-label">In the lab</span>
            <span className="lesson-lab-what">{labTitle(jali, resolved.ref)}</span>
          </span>
          {on ? (
            <span className="lesson-lab-state">Beside this lesson</span>
          ) : (
            <Button size="sm" tone="signal" onClick={() => lab.show(resolved.ref)}>
              Show in the lab
            </Button>
          )}
        </span>
      </Reticle>
    </aside>
  );
}

/** What the lab shows, by name: a packet with its capture's, which its short pane title leaves to the list. */
function labTitle(jali: Jali, ref: ObjectRef): string {
  const title = kindRules(jali).title(ref);
  const at = packetOf(ref);
  return at ? `${title} · ${captureTitle(at.capture)}` : title;
}
