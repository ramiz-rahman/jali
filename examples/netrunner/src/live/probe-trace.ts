/**
 * The probe's trace: the domain at the root and one branch per thing a probe finds out (who holds the registration,
 * who serves its DNS, which network carries its addresses, who takes its mail, what it offers browsers, who certifies
 * it, which services it has proved itself to). Each branch says its state while its sources answer, then what they
 * mean in a line; locked, it reads out the particulars. No network and no React here.
 */
import type { Remote } from "#src/store.ts";
import { DAY, plural } from "#src/format.ts";
import type { ProbeSession } from "./probe";
import {
  caOf,
  factsOf,
  findings,
  holderName,
  issuerName,
  readDnsHosts,
  readMail,
  readSpf,
  readTxt,
  type ProbeFacts,
  type Tone,
} from "./probe-insights";
import {
  nameKey,
  addresses,
  advertisesH3,
  certificateWindow,
  parseHttps,
  subdomains,
  type DnsResult,
  type DnsType,
} from "./probe-model";

export type TraceId = "registry" | "dns" | "network" | "mail" | "web" | "certs" | "services";

/** Not asked, waiting on a source, answered, or every source failed. */
export type NodeState = "idle" | "loading" | "ready" | "failed";

export type TraceNode = {
  id: TraceId;
  label: string;
  /** Who is asked, as the readout and the waiting line name it. */
  source: string;
  state: NodeState;
  /** What it means, in a few words. */
  value?: string;
  detail?: string;
  /** The worst check about this branch, if any; the checks themselves say what. */
  tone?: Tone;
  /** How long the slowest of its sources took, in ms. */
  ms?: number;
  /** Why it failed, from the source. */
  error?: string;
  /** When a rate-limited source may be asked again. */
  retryAt?: number;
};

const few = (items: readonly string[], shown = 3) =>
  items.length <= shown
    ? items.join(", ")
    : `${items.slice(0, shown).join(", ")} +${items.length - shown}`;

/** A branch's state from its sources': waiting while any is out, answered once any has answered. */
function stateOf(sources: readonly Remote<unknown>[]): NodeState {
  if (sources.some((r) => r.status === "loading")) return "loading";
  if (sources.some((r) => r.status === "ready")) return "ready";
  if (sources.some((r) => r.status === "failed")) return "failed";
  return "idle";
}

const slowest = (sources: readonly Remote<unknown>[]) => {
  const times = sources.flatMap((r) => {
    const ms = r.status === "ready" ? r.ms : undefined;
    return ms === undefined ? [] : [ms];
  });
  return times.length ? Math.max(...times) : undefined;
};

const errorOf = (sources: readonly Remote<unknown>[]) =>
  sources.flatMap((r) => (r.status === "failed" ? [r.error] : []))[0];

const retryAtOf = (sources: readonly Remote<unknown>[]) => {
  const times = sources.flatMap((r) => (r.status === "failed" && r.retryAt ? [r.retryAt] : []));
  return times.length ? Math.max(...times) : undefined;
};

const dnsOf = (session: ProbeSession, ...types: DnsType[]): Remote<DnsResult>[] =>
  types.flatMap((type) => Object.values(session.dns[type]));

/** Which branch each check is about. */
const CHECK_NODE: Record<string, TraceId> = {
  hold: "registry",
  expiry: "registry",
  nameservers: "dns",
  caa: "certs",
  spf: "mail",
};
const RANK: Record<Tone, number> = { problem: 0, note: 1, ok: 2 };

function tones(f: ProbeFacts, now: number): Partial<Record<TraceId, Tone>> {
  const out: Partial<Record<TraceId, Tone>> = {};
  for (const check of findings(f, now)) {
    if (check.tone === "ok") continue;
    const id = check.id.startsWith("route-") ? "network" : CHECK_NODE[check.id];
    if (!id) continue;
    const had = out[id];
    if (!had || RANK[check.tone] < RANK[had]) out[id] = check.tone;
  }
  return out;
}

/** The resolved addresses, each once, in the order the resolvers gave them. */
const addressesOf = (session: ProbeSession) =>
  addresses(dnsOf(session, "A", "AAAA").flatMap((r) => (r.status === "ready" ? [r.data] : [])));

/** Every branch, in the order they are drawn. */
export function traceOf(session: ProbeSession, now = Date.now()): TraceNode[] {
  const f = factsOf(session);
  const tone = tones(f, now);
  const node = (
    id: TraceId,
    label: string,
    source: string,
    sources: Remote<unknown>[],
    read: () => Pick<TraceNode, "value" | "detail">,
  ): TraceNode => {
    const state = stateOf(sources);
    return {
      id,
      label,
      source,
      state,
      tone: tone[id],
      ms: slowest(sources),
      error: state === "failed" ? errorOf(sources) : undefined,
      retryAt: state === "failed" ? retryAtOf(sources) : undefined,
      ...(state === "ready" ? read() : {}),
    };
  };

  const ips = addressesOf(session);
  const nets = ips.flatMap((ip) => {
    const n = session.networks[ip];
    return n ? [n] : [];
  });
  // Addresses come first: while A or AAAA is out, or with no addresses at all, the branch waits on them.
  const addressed = dnsOf(session, "A", "AAAA");
  const routing =
    addressed.some((r) => r.status === "loading") || !nets.length ? [...addressed, ...nets] : nets;

  return [
    node("registry", "Registry", "rdap.org", [session.rdap], () => {
      const r = f.rdap;
      if (!r) return {};
      const own = nameKey(r.domain) === f.domain;
      return {
        value: r.registrar ?? "Registrar not reported",
        detail: [
          r.created ? `since ${r.created.slice(0, 4)}` : undefined,
          own ? undefined : `as ${nameKey(r.domain)}`,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }),
    node("dns", "DNS", "Cloudflare + Google", dnsOf(session, "NS"), () => {
      const ns = f.records.NS ?? [];
      if (!ns.length)
        return { value: "No NS record at this name", detail: "served by a parent zone" };
      const hosts = readDnsHosts(ns, f.domain);
      return {
        value: hosts.providers.length ? hosts.providers.join(" and ") : nameKey(ns[0] ?? ""),
        detail: plural(ns.length, "name server"),
      };
    }),
    node("network", "Network", "RIPEstat", routing, () => {
      if (!ips.length) return { value: "No addresses", detail: "no A or AAAA record" };
      const holders = new Map<number, string>();
      for (const n of f.networks) for (const a of n.asns) holders.set(a.asn, holderName(a.holder));
      const first = [...holders][0];
      return {
        value: first ? first[1] : "Origin not reported",
        detail: [
          first ? `AS${first[0]}${holders.size > 1 ? ` +${holders.size - 1}` : ""}` : undefined,
          plural(ips.length, "address", "addresses"),
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }),
    node("mail", "Mail", "Cloudflare + Google", dnsOf(session, "MX"), () => {
      const mail = readMail(f.records.MX ?? [], f.domain);
      if (mail.kind === "none") return { value: "No mail servers" };
      if (mail.kind === "null") return { value: "Refuses all mail", detail: "null MX" };
      const mx = f.records.MX ?? [];
      return {
        value: mail.providers.length ? mail.providers.join(" and ") : (mail.unknown[0] ?? ""),
        detail: plural(mx.length, "mail server"),
      };
    }),
    node("web", "Web", "Cloudflare + Google", dnsOf(session, "HTTPS"), () => {
      const https = (f.records.HTTPS ?? []).map(parseHttps).find((r) => r.decoded);
      if (!https)
        return { value: "No HTTPS record", detail: "browsers learn the protocol on connecting" };
      return {
        value: advertisesH3(https)
          ? "HTTP/3"
          : https.alpn.includes("h2")
            ? "HTTP/2"
            : "HTTPS record",
        detail: https.ech ? "Encrypted ClientHello" : undefined,
      };
    }),
    node("certs", "Certificates", "Cert Spotter", [session.certificates], () => {
      const certs = f.certificates ?? [];
      const live = certs.filter((c) => certificateWindow(c, now) === "valid");
      const cas = [...new Set(live.map((c) => issuerName(c.issuer)))];
      const subs = subdomains(certs, f.domain).filter((n) => !n.startsWith("*."));
      return {
        value: cas.length ? few(cas) : certs.length ? "None in date" : "None logged",
        detail: [
          live.length ? `${live.length} in date` : undefined,
          subs.length ? plural(subs.length, "subdomain") : undefined,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }),
    node("services", "Services", "Cloudflare + Google", dnsOf(session, "TXT"), () => {
      const names = [
        ...new Set(
          (f.records.TXT ?? [])
            .map(readTxt)
            .flatMap((t) => (t.kind === "verification" && t.service ? [t.service] : [])),
        ),
      ];
      return names.length
        ? { value: few(names), detail: plural(names.length, "verified service") }
        : { value: "None found", detail: "no verification tokens" };
    }),
  ];
}

// ---- Readouts ---------------------------------------------------------------------------------------------------

export type TraceReadoutRow = {
  label: string;
  value: string;
  /** Set in mono: a name or number to copy. */
  mono?: boolean;
  /** The label is a host or address: set in mono too. */
  monoLabel?: boolean;
  /** The source's own words, on hover. */
  hint?: string;
};

export type TraceReadout = {
  rows: TraceReadoutRow[];
  /** The one thing not to read into it. */
  caveat?: string;
  /** Where the raw records are: a DNS console row, or the certificate section. */
  records?: DnsType;
  section?: "certs";
};

const date = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : undefined;
};

/** Whole calendar years from one moment to another: an anniversary counts on its day. */
function yearsSince(from: number, to: number): number {
  const a = new Date(from);
  const b = new Date(to);
  const years = b.getUTCFullYear() - a.getUTCFullYear();
  const before =
    b.getUTCMonth() < a.getUTCMonth() ||
    (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate());
  return before ? years - 1 : years;
}

const LOCKS: readonly (readonly [RegExp, string])[] = [
  [/transfer prohibited/i, "transfer"],
  [/delete prohibited/i, "deletion"],
  [/update prohibited/i, "changes"],
  [/renew prohibited/i, "renewal"],
];

/** RDAP's EPP statuses in words: what the domain is locked against, or what it is going through. */
export function readStatus(status: readonly string[]): string {
  const locked = LOCKS.filter(([match]) => status.some((s) => match.test(s))).map(
    ([, word]) => word,
  );
  const other = status.filter(
    (s) => !/prohibited|^(ok|active)$/i.test(s) && !/associated/i.test(s),
  );
  const parts = [
    locked.length
      ? `${locked
          .join(", ")
          .replace(/, (\w+)$/, " and $1")
          .replace(/^\w/, (c) => c.toUpperCase())} locked`
      : undefined,
    ...other,
  ].filter(Boolean);
  return parts.join(" · ") || "No locks";
}

const ALPN: Record<string, string> = { h3: "HTTP/3", h2: "HTTP/2", "http/1.1": "HTTP/1.1" };

/** A locked branch's particulars. */
export function readoutOf(id: TraceId, session: ProbeSession, now = Date.now()): TraceReadout {
  const f = factsOf(session);
  switch (id) {
    case "registry": {
      const r = f.rdap;
      if (!r) return { rows: [] };
      const own = nameKey(r.domain) === f.domain;
      const created = date(r.created);
      const expires = date(r.expires);
      const left = r.expires ? Math.floor((Date.parse(r.expires) - now) / DAY) : NaN;
      const years = r.created ? yearsSince(Date.parse(r.created), now) : NaN;
      return {
        rows: [
          {
            label: "Record for",
            value: own ? nameKey(r.domain) : `${nameKey(r.domain)}, the registered parent`,
            mono: true,
          },
          { label: "Registrar", value: r.registrar ?? "Not reported" },
          {
            label: "Created",
            value: created
              ? `${created}${Number.isFinite(years) ? ` · ${plural(years, "year")} ago` : ""}`
              : "Not reported",
          },
          {
            label: "Expires",
            value: expires
              ? `${expires}${Number.isFinite(left) ? (left < 0 ? " · expired" : ` · in ${plural(left, "day")}`) : ""}`
              : "Not reported",
          },
          { label: "Status", value: readStatus(r.status), hint: r.status.join(", ") },
          {
            label: "Name servers",
            value: r.nameservers.map(nameKey).join("  ") || "Not reported",
            mono: true,
          },
        ],
        caveat: "A registration names who holds the domain, not who runs the site on it.",
      };
    }
    case "network": {
      return {
        rows: addressesOf(session).map((ip): TraceReadoutRow => {
          const n = session.networks[ip];
          const value =
            !n || n.status === "idle" || n.status === "loading"
              ? "asking RIPEstat"
              : n.status === "failed"
                ? n.error
                : !n.data.announced
                  ? `${n.data.prefix} · not announced`
                  : [
                      n.data.prefix,
                      ...n.data.asns.map((a) => `AS${a.asn} ${holderName(a.holder)}`),
                    ].join(" · ");
          return { label: ip, value, mono: true, monoLabel: true };
        }),
        caveat:
          "The network announcing an address carries its traffic. Behind a CDN or host, that is not the site's owner.",
        records: "A",
      };
    }
    case "dns": {
      const ns = f.records.NS ?? [];
      return {
        rows: ns.map((host) => ({
          label: nameKey(host),
          value: readDnsHosts([host], f.domain).providers[0] ?? "Provider not recognized",
          monoLabel: true,
        })),
        records: "NS",
      };
    }
    case "mail": {
      const mx = f.records.MX ?? [];
      const spf = (f.records.TXT ?? []).map(readTxt).find((t) => t.kind === "spf");
      const rows: TraceReadoutRow[] = mx.map((data) => {
        const [priority = "", host = ""] = data.trim().split(/\s+/);
        const who = readMail([data], f.domain);
        return {
          label: nameKey(host) || ".",
          value: [
            who.kind === "null"
              ? "takes no mail"
              : who.kind === "hosts"
                ? who.providers[0]
                : undefined,
            `priority ${priority}`,
          ]
            .filter(Boolean)
            .join(" · "),
          monoLabel: true,
        };
      });
      if (spf) {
        const read = readSpf(spf.text);
        const via = [...new Set(read.includes.map((i) => i.sender ?? i.domain))];
        rows.push({
          label: "Sends through",
          value: via.length ? via.join(", ") : "only the servers the record names",
          hint: spf.text,
        });
        if (read.all) rows.push({ label: "Anyone else", value: read.all.meaning });
      } else rows.push({ label: "SPF", value: "No SPF record" });
      return { rows, records: "MX" };
    }
    case "web": {
      const https = (f.records.HTTPS ?? []).map(parseHttps).find((r) => r.decoded);
      if (!https) return { rows: [], records: "HTTPS" };
      return {
        rows: [
          {
            label: "Protocols",
            value: https.alpn.map((a) => ALPN[a] ?? a).join(", ") || "None named",
          },
          { label: "Encrypted ClientHello", value: https.ech ? "Keys published" : "Not offered" },
          ...(https.ipv4.length
            ? [{ label: "IPv4 hints", value: https.ipv4.join("  "), mono: true }]
            : []),
          ...(https.ipv6.length
            ? [{ label: "IPv6 hints", value: https.ipv6.join("  "), mono: true }]
            : []),
        ],
        caveat: "What DNS offers, not what this browser used.",
        records: "HTTPS",
      };
    }
    case "certs": {
      const certs = f.certificates ?? [];
      const live = certs.filter((c) => certificateWindow(c, now) === "valid");
      const byCa = new Map<string, number>();
      for (const c of live)
        byCa.set(issuerName(c.issuer), (byCa.get(issuerName(c.issuer)) ?? 0) + 1);
      const newest = [...certs].sort((a, b) => Date.parse(b.before) - Date.parse(a.before))[0];
      return {
        rows: [
          ...[...byCa].map(([ca, n]) => ({
            label: ca,
            value: `${n} in date`,
            hint: caOf(ca) ? undefined : "Not a CA this tool knows by name",
          })),
          ...(newest
            ? [
                {
                  label: "Newest",
                  value: `${date(newest.before) ?? newest.before} · ${newest.names[0] ?? ""}`,
                },
              ]
            : []),
        ],
        caveat: "The first page of the public logs: issuances, not what the server presents today.",
        section: "certs",
      };
    }
    case "services": {
      return {
        rows: (f.records.TXT ?? [])
          .map(readTxt)
          .filter((t) => t.kind === "verification")
          .map((t) => ({
            label: t.service ?? "Unknown",
            value: t.text.length > 48 ? `${t.text.slice(0, 47)}…` : t.text,
            mono: true,
            hint: t.guessed ? "Service named from the token itself" : undefined,
          })),
        caveat: "Each token was placed to prove control of the domain. It may outlive the account.",
        records: "TXT",
      };
    }
  }
}
