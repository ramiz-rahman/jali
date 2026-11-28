/**
 * Probe a domain: its trace at the head (what each public source says it is, and what they say together), then the
 * raw DNS from two resolvers and the certificates in public logs. The domain is the pane's param, so it is in the URL.
 */
import { useState, type ReactNode } from "react";
import { Globe } from "lucide-react";
import { definePane, useActivity, useCommands, type PaneProps } from "jali-layout/react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Panel } from "#src/vendor/cyberspec/components/ui/panel.tsx";
import { TextField } from "#src/vendor/cyberspec/components/ui/text-field.tsx";
import { isPending, probeCertificates, probeOf, probeStore, startProbe } from "#src/live/probe.ts";
import { normalizeDomain, subdomains, type DnsType } from "#src/live/probe-model.ts";
import type { Remote } from "#src/store.ts";
import { RemoteState } from "#src/ui/molecules/remote-state.tsx";
import { Empty } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";
import { Live } from "#src/ui/atoms/badges.tsx";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { CertTimeline } from "./certs";
import { DnsConsole } from "./dns";
import { ProbeTrace } from "./trace";

const probeParams = { domain: String };

/** Up to this many names in the certificates, the list starts open; more, and it waits to be asked for. */
const NAMES_OPEN = 12;

/** Under a source that asked to be left alone for a while: until when, and that a new Probe waits too. */
const cooldownNote = (at: number) => (
  <p className="live-note">
    Retry after {new Date(at).toLocaleTimeString()}. A new Probe respects this cooldown too.
  </p>
);

/** A section's state, in the probe's own words for one that has not run and one held back. */
function Section<T>(props: {
  value: Remote<T>;
  label: string;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  return (
    <RemoteState
      {...props}
      idle={<Empty title={`${props.label} has not run`}>Press Probe to query this source.</Empty>}
      cooldownNote={cooldownNote}
    />
  );
}

function ProbeBody({ params, paused, openHere, openBeside }: PaneProps<typeof probeParams>) {
  const session = useStore(probeStore, (all) => probeOf(all, params.domain));
  const [input, setInput] = useState(params.domain);
  const [error, setError] = useState<string>();
  const [dnsOpen, setDnsOpen] = useState<DnsType>();
  const pending = isPending(session);
  useActivity(pending ? "loading" : "idle");
  const submit = () => {
    try {
      const domain = normalizeDomain(input);
      setError(undefined);
      // The domain is the pane's param, so it is in the address: a new domain is a new ref.
      if (domain !== params.domain) {
        const result = openHere(probe({ domain }));
        if (!result.ok) {
          setError(
            result.message ?? "The pane could not change domain. Try opening the probe as a pane.",
          );
          return;
        }
      }
      startProbe(domain);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enter a valid domain.");
    }
  };
  useCommands([{ id: "probe.run", title: `Probe ${params.domain}`, run: submit }]);
  const certs = session.certificates.status === "ready" ? session.certificates.data : undefined;
  const discovered = certs ? subdomains(certs, params.domain) : [];
  /** Probe a name found in the certificates, in a pane beside, started at once. */
  const probeBeside = (name: string) => {
    startProbe(name);
    openBeside(probe({ domain: name }));
  };
  return (
    <PaneBody className="live-measure live-probe">
      <header className="live-measure-head">
        <div>
          <h2>Probe a domain</h2>
          <p>
            DNS, registration, announcing networks, and certificates in public logs. Queries go to
            the named public sources.
          </p>
        </div>
      </header>
      <form
        className="live-probe-form"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          label="Domain"
          name="domain"
          value={input}
          onValueChange={setInput}
          error={error}
          placeholder="example.com"
          title="A hostname. International names are converted to ASCII (punycode)."
          autoComplete="off"
          autoCapitalize="none"
        />
        <Button type="submit" tone="signal">
          {pending ? "Restart probe" : "Probe"}
        </Button>
      </form>
      {!session.startedAt ? (
        <Empty title="Nothing is sent until you press Probe">
          You get who registered the domain, who serves its DNS and mail, the network that carries
          its addresses, the certificates logged for it, and what those sources say together.
        </Empty>
      ) : (
        <>
          <ProbeTrace session={session} onRecords={setDnsOpen} />
          <Panel title="DNS / two resolvers" actions={<Live>Live · Cloudflare + Google</Live>}>
            <DnsConsole session={session} open={dnsOpen} setOpen={setDnsOpen} paused={paused} />
          </Panel>
          <div className="live-probe-section" data-probe-section="certs" tabIndex={-1}>
            <Panel title="Certificate transparency" actions={<Live>Live · Cert Spotter</Live>}>
              <p className="live-note">
                The first page of logged issuances, subdomains included: evidence a certificate was
                issued, not that a server presents it today.
              </p>
              <Section
                label="Cert Spotter"
                value={session.certificates}
                retry={() => void probeCertificates(params.domain)}
              >
                {(data) =>
                  data.length ? (
                    <CertTimeline certs={data} />
                  ) : (
                    <Empty title="No issuances in this response">
                      This does not prove the host has no TLS certificate.
                    </Empty>
                  )
                }
              </Section>
              {discovered.length ? (
                <details
                  className="live-discoveries live-names"
                  open={discovered.length <= NAMES_OPEN}
                >
                  <summary>Names in these certificates · {discovered.length}</summary>
                  <ul>
                    {discovered.map((name) => (
                      <li key={name}>
                        {name.startsWith("*.") ? (
                          <span className="live-name" title="A wildcard is a pattern, not a host">
                            {name}
                            <small>pattern</small>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="live-name"
                            onClick={() => probeBeside(name)}
                            aria-label={`Probe ${name} in a pane beside`}
                            title="Probe in a pane beside"
                          >
                            {name}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Panel>
          </div>
        </>
      )}
    </PaneBody>
  );
}

export const probe = definePane("probe", {
  params: probeParams,
  title: ({ domain }) => `Probe · ${domain}`,
  icon: Globe,
  width: { min: 300, comfortable: 620 },
  Component: (props) => <ProbeBody key={props.params.domain} {...props} />,
});
