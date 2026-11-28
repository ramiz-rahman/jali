/** A step's "Try it on your network": what to run on your own machine, one line per OS, and the tool that reads it. */
import { useJali } from "jali-layout/react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import type { Step as StepData } from "#src/course/types.ts";
import { guessOs, OS_LABEL, type Os } from "#src/scans/commands.ts";
import { CommandLine } from "#src/ui/molecules/command-line.tsx";
import { kindRules } from "../kind-rules";
import type { Lab } from "../lab";
import { Prose } from "../prose";
import { targetRef } from "../refs";

const OSES: Os[] = ["macos", "linux", "windows"];

/** One labelled, copyable line per OS, the reader's own first. */
function Commands({ commands }: { commands: Record<Os, string> }) {
  const mine = guessOs(navigator.userAgent);
  const order = [mine, ...OSES.filter((o) => o !== mine)];
  return (
    <dl className="lesson-try-commands">
      {order.map((os) => (
        <div key={os} className="lesson-try-command">
          <dt>{OS_LABEL[os]}</dt>
          <dd>
            <CommandLine os={os} command={commands[os]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function TryIt({
  tryIt,
  lab,
  onTerm,
}: {
  tryIt: NonNullable<StepData["tryIt"]>;
  lab: Lab;
  onTerm: (id: string) => void;
}) {
  const jali = useJali();
  const resolved = targetRef(tryIt.open);
  return (
    <aside className="lesson-try" aria-label="Try it on your network">
      <Badge tone="flag">Try it on your network</Badge>
      <Prose body={tryIt.body} onTerm={onTerm} />
      {tryIt.commands ? <Commands commands={tryIt.commands} /> : null}
      {tryIt.result ? <Prose body={tryIt.result} onTerm={onTerm} /> : null}
      {resolved.ok ? (
        <Button size="sm" tone="signal" onClick={() => lab.show(resolved.ref)}>
          Open {kindRules(jali).title(resolved.ref)}
        </Button>
      ) : null}
    </aside>
  );
}
