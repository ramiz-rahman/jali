/**
 * How to make one kind of scan on one OS: the built-in way, then the thorough way when there is one, each as the
 * exact lines to run. A line is a prompt, the command and a copy key in one frame; a tool to install first is its
 * own line above, numbered, so the order is never in doubt.
 */
import { ExternalLink } from "lucide-react";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import type { Os, ScanCommand, ScanWay } from "#src/scans/commands.ts";
import { CommandLine } from "#src/ui/molecules/command-line.tsx";

/** A sentence with `code` in backticks. */
function Note({ text }: { text: string }) {
  return (
    <p className="scan-way-note">
      {text
        .split(/(`[^`]+`)/)
        .map((part, i) =>
          part.startsWith("`") && part.endsWith("`") ? (
            <code key={i}>{part.slice(1, -1)}</code>
          ) : (
            part
          ),
        )}
    </p>
  );
}

function Way({
  os,
  title,
  way,
  needs,
  gain,
}: {
  os: Os;
  title: string;
  way: ScanWay;
  needs?: string;
  gain?: string;
}) {
  const install = way.install;
  const step = (n: number, text: string) => (
    <span className="scan-way-step">
      {install ? <span className="scan-way-step-n">{n}</span> : null}
      {text}
    </span>
  );
  const run = way.admin
    ? os === "windows"
      ? "Run in a terminal opened as Administrator"
      : "Run · it asks for your password"
    : "Run";
  return (
    <section className="scan-way" aria-label={title}>
      <div className="scan-way-head">
        <h4 className="scan-way-title">{title}</h4>
        {needs ? <Badge tone="mute">Needs {needs}</Badge> : null}
      </div>
      {gain ? <p className="scan-way-gain">{gain}</p> : null}
      {install ? (
        <>
          {step(
            1,
            `Install ${needs ?? "it"} once${install.label && "command" in install ? ` · ${install.label}` : ""}`,
          )}
          {"command" in install ? (
            <CommandLine os={os} command={install.command} />
          ) : (
            <a className="scan-way-link" href={install.href} target="_blank" rel="noreferrer">
              {install.label}
              <ExternalLink aria-hidden />
            </a>
          )}
        </>
      ) : null}
      {install || way.admin ? step(2, run) : null}
      <CommandLine os={os} command={way.command} />
      {way.note ? <Note text={way.note} /> : null}
    </section>
  );
}

/** The recipe for one kind of scan on one OS. */
export function ScanRecipe({ os, c }: { os: Os; c: ScanCommand }) {
  return (
    <div className="scan-recipe">
      <p className="scan-recipe-what">{c.what}</p>
      <Way os={os} title="Built in" way={c.builtIn} />
      {c.thorough ? (
        <Way
          os={os}
          title="More thorough"
          way={c.thorough}
          needs={c.thorough.tool}
          gain={c.thorough.gain}
        />
      ) : null}
    </div>
  );
}
