/**
 * What a probe adds up to, worked out from its sources with no network and no React in it. Records are decoded into
 * what they say about the domain (TXT into SPF, DMARC and site-verification tokens that name a service; MX, NS and
 * SPF includes into the providers behind them), the sources are checked against each other (CAA against the CAs in
 * CT, the registry's nameservers against the zone's). The trace (probe-trace.ts) sums them up.
 *
 * Every provider name is a match on a known host or token. An unknown host is left unnamed, never guessed.
 */
import { DAY, plural } from "#src/format.ts";
import type { ProbeSession } from "./probe";
import {
  nameKey,
  certificateWindow,
  DNS_TYPES,
  type Certificate,
  type DnsType,
  type Network,
  type Registration,
} from "./probe-model";

const under = (host: string, suffix: string) => host === suffix || host.endsWith(`.${suffix}`);

/** The first entry whose suffix the host sits under. */
function bySuffix(host: string, table: readonly (readonly [string, string])[]): string | undefined {
  const h = nameKey(host);
  return table.find(([suffix]) => under(h, suffix))?.[1];
}

// ---- Records ---------------------------------------------------------------------------------------------------

/** A TXT record's text: Cloudflare quotes each string and Google does not; long records come split into strings. */
export function txtText(data: string): string {
  const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  return (parts.length ? parts.join("") : data).replace(/\\(.)/g, "$1");
}

/** Each record type's data at the probed name, from both resolvers, each once. Signatures are left out. */
export function recordsOf(session: ProbeSession): Partial<Record<DnsType, string[]>> {
  const out: Partial<Record<DnsType, string[]>> = {};
  for (const type of Object.keys(DNS_TYPES) as DnsType[]) {
    const seen = new Set<string>();
    for (const r of Object.values(session.dns[type]))
      if (r.status === "ready")
        for (const row of r.data.answers)
          if (row.type === DNS_TYPES[type] && nameKey(row.name) === session.domain)
            seen.add(type === "TXT" ? txtText(row.data) : row.data.replace(/\.$/, ""));
    if (seen.size) out[type] = [...seen];
  }
  return out;
}

// ---- TXT -------------------------------------------------------------------------------------------------------

export type TxtKind = "spf" | "dmarc" | "dkim" | "verification" | "other";
export type TxtReading = {
  kind: TxtKind;
  /** For a verification token: the service it proves the domain to. */
  service?: string;
  /** The service was read from the token's own name, not a known token. */
  guessed?: boolean;
  text: string;
};

/** Known token prefixes, matched up to the "=" or ":" that follows. */
const TOKENS: readonly (readonly [string, string])[] = [
  ["google-site-verification", "Google"],
  ["facebook-domain-verification", "Meta"],
  ["apple-domain-verification", "Apple"],
  ["atlassian-domain-verification", "Atlassian"],
  ["status-page-domain-verification", "Atlassian Statuspage"],
  ["docusign", "DocuSign"],
  ["adobe-idp-site-verification", "Adobe"],
  ["adobe-sign-verification", "Adobe Acrobat Sign"],
  ["stripe-verification", "Stripe"],
  ["globalsign-domain-verification", "GlobalSign"],
  ["_globalsign-domain-verification", "GlobalSign"],
  ["slack-domain-verification", "Slack"],
  ["onetrust-domain-verification", "OneTrust"],
  ["hubspot-developer-verification", "HubSpot"],
  ["dropbox-domain-verification", "Dropbox"],
  ["cisco-ci-domain-verification", "Webex"],
  ["miro-verification", "Miro"],
  ["twilio-domain-verification", "Twilio"],
  ["1password-site-verification", "1Password"],
  ["canva-site-verification", "Canva"],
  ["openai-domain-verification", "OpenAI"],
  ["anthropic-domain-verification", "Anthropic"],
  ["mongodb-site-verification", "MongoDB"],
  ["yandex-verification", "Yandex"],
  ["teamviewer-sso-verification", "TeamViewer"],
  ["postman-domain-verification", "Postman"],
  ["wiz-domain-verification", "Wiz"],
  ["zoom-domain-verification", "Zoom"],
  ["knowbe4-site-verification", "KnowBe4"],
  ["keybase-site-verification", "Keybase"],
  ["have-i-been-pwned-verification", "Have I Been Pwned"],
  ["gitlab-pages-verification-code", "GitLab Pages"],
  ["amazonses", "Amazon SES"],
];

/** A token named after its service: "acme-domain-verification=…", "acme_site_verify:…". */
const NAMED_TOKEN =
  /^_?([a-z0-9][a-z0-9-]*?)[-_](?:(?:site|domain|sso|developer)[-_])?verif(?:y|ication)(?:[-_]code)?\s*[=:]/i;

const title = (word: string) =>
  word
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** What a TXT record is: email policy, a proof of ownership for a named service, or something else. */
export function readTxt(text: string): TxtReading {
  const t = text.trim();
  if (/^v=spf1(\s|$)/i.test(t)) return { kind: "spf", text: t };
  if (/^v=DMARC1\s*(;|$)/i.test(t)) return { kind: "dmarc", text: t };
  if (/^v=DKIM1\s*(;|$)/i.test(t)) return { kind: "dkim", text: t };
  if (/^MS=ms\d+$/i.test(t)) return { kind: "verification", service: "Microsoft 365", text: t };
  if (/^ZOOM_verify_/i.test(t)) return { kind: "verification", service: "Zoom", text: t };
  const key = /^([^=:\s]+)\s*[=:]/.exec(t)?.[1]?.toLowerCase();
  const known = key && TOKENS.find(([prefix]) => prefix === key)?.[1];
  if (known) return { kind: "verification", service: known, text: t };
  const named = NAMED_TOKEN.exec(t)?.[1];
  if (named) return { kind: "verification", service: title(named), guessed: true, text: t };
  return { kind: "other", text: t };
}

// ---- SPF -------------------------------------------------------------------------------------------------------

/** Senders that SPF includes name, by the included domain. */
const SPF_SENDERS: readonly (readonly [string, string])[] = [
  ["_spf.mx.cloudflare.net", "Cloudflare Email Routing"],
  ["google.com", "Google Workspace"],
  ["spf.protection.outlook.com", "Microsoft 365"],
  ["sendgrid.net", "SendGrid"],
  ["mailgun.org", "Mailgun"],
  ["amazonses.com", "Amazon SES"],
  ["servers.mcsv.net", "Mailchimp"],
  ["spf.mandrillapp.com", "Mailchimp Transactional"],
  ["_spf.salesforce.com", "Salesforce"],
  ["mail.zendesk.com", "Zendesk"],
  ["messagingengine.com", "Fastmail"],
  ["zoho.com", "Zoho Mail"],
  ["zoho.eu", "Zoho Mail"],
  ["mtasv.net", "Postmark"],
  ["createsend.com", "Campaign Monitor"],
  ["mktomail.com", "Marketo"],
  ["hubspotemail.net", "HubSpot"],
  ["sparkpostmail.com", "SparkPost"],
  ["intercom.io", "Intercom"],
  ["helpscoutemail.com", "Help Scout"],
  ["protonmail.ch", "Proton Mail"],
  ["freshdesk.com", "Freshdesk"],
];

export type SpfAll = { qualifier: "+" | "-" | "~" | "?"; meaning: string };
export type SpfReading = {
  includes: { domain: string; sender?: string }[];
  all?: SpfAll;
  redirect?: string;
  /** DNS lookups the record itself costs; its includes may cost more. Receivers stop at 10. */
  lookups: number;
};

const ALL_MEANING: Record<SpfAll["qualifier"], string> = {
  "-": "mail from anyone else fails",
  "~": "mail from anyone else is suspect (soft fail)",
  "?": "says nothing about anyone else (neutral)",
  "+": "anyone at all may send as this domain",
};

export function readSpf(text: string): SpfReading {
  const terms = text.trim().split(/\s+/).slice(1);
  const includes: SpfReading["includes"] = [];
  let all: SpfAll | undefined;
  let redirect: string | undefined;
  let lookups = 0;
  for (const term of terms) {
    const [, q = "+", mech = "", arg] = /^([+\-~?]?)([a-z0-9]+)(?:[:=/](.*))?$/i.exec(term) ?? [];
    const m = mech.toLowerCase();
    if (["include", "a", "mx", "ptr", "exists"].includes(m)) lookups++;
    if (m === "include" && arg)
      includes.push({ domain: nameKey(arg), sender: bySuffix(arg, SPF_SENDERS) });
    else if (m === "redirect" && arg) {
      lookups++;
      redirect = nameKey(arg);
    } else if (m === "all") {
      const qualifier = q as SpfAll["qualifier"];
      all = { qualifier, meaning: ALL_MEANING[qualifier] };
    }
  }
  return { includes, all, redirect, lookups };
}

// ---- MX and NS -------------------------------------------------------------------------------------------------

const MAIL_HOSTS: readonly (readonly [string, string])[] = [
  ["mx.cloudflare.net", "Cloudflare Email Routing"],
  ["cf-emailsecurity.net", "Cloudflare Email Security"],
  ["google.com", "Google Workspace"],
  ["googlemail.com", "Google Workspace"],
  ["mail.protection.outlook.com", "Microsoft 365"],
  ["pphosted.com", "Proofpoint"],
  ["ppe-hosted.com", "Proofpoint Essentials"],
  ["mimecast.com", "Mimecast"],
  ["messagingengine.com", "Fastmail"],
  ["zoho.com", "Zoho Mail"],
  ["zoho.eu", "Zoho Mail"],
  ["zoho.in", "Zoho Mail"],
  ["protonmail.ch", "Proton Mail"],
  ["amazonaws.com", "Amazon SES"],
  ["secureserver.net", "GoDaddy"],
  ["icloud.com", "iCloud Mail"],
  ["iphmx.com", "Cisco Secure Email"],
  ["barracudanetworks.com", "Barracuda"],
  ["yandex.net", "Yandex Mail"],
  ["mailgun.org", "Mailgun"],
  ["emailsrvr.com", "Rackspace Email"],
];

const DNS_HOSTS: readonly (readonly [string, string])[] = [
  ["cloudflare.com", "Cloudflare"],
  ["googledomains.com", "Google Cloud DNS"],
  ["google.com", "Google"],
  ["domaincontrol.com", "GoDaddy"],
  ["nsone.net", "NS1"],
  ["akam.net", "Akamai"],
  ["dynect.net", "Oracle Dyn"],
  ["registrar-servers.com", "Namecheap"],
  ["digitalocean.com", "DigitalOcean"],
  ["vercel-dns.com", "Vercel"],
  ["dnsimple.com", "DNSimple"],
  ["hetzner.com", "Hetzner"],
  ["ovh.net", "OVHcloud"],
  ["gandi.net", "Gandi"],
  ["wixdns.net", "Wix"],
  ["linode.com", "Linode"],
  ["dns-parking.com", "Hostinger"],
];

/** A host's operator: a known provider, the domain itself, or unknown. */
function operator(
  host: string,
  domain: string,
  table: readonly (readonly [string, string])[],
): string | undefined {
  const h = nameKey(host);
  if (/(^|\.)awsdns-\d+\./.test(h) && table === DNS_HOSTS) return "Amazon Route 53";
  if (/(^|\.)azure-dns\./.test(h) && table === DNS_HOSTS) return "Azure DNS";
  if (/(^|\.)ultradns\./.test(h) && table === DNS_HOSTS) return "UltraDNS";
  return bySuffix(h, table) ?? (under(h, domain) ? "Self-hosted" : undefined);
}

/** An MX record's host, or "." for a null MX. */
const mxHost = (data: string) => nameKey(data.trim().split(/\s+/)[1] ?? "") || ".";

export type MailReading =
  | { kind: "none" }
  | { kind: "null" }
  | { kind: "hosts"; providers: string[]; unknown: string[] };

/** Who receives the domain's mail, from its MX hosts. */
export function readMail(mx: readonly string[], domain: string): MailReading {
  if (!mx.length) return { kind: "none" };
  const hosts = mx.map(mxHost);
  if (hosts.every((h) => h === "." || h === "")) return { kind: "null" };
  const providers = new Set<string>();
  const unknown: string[] = [];
  for (const h of hosts) {
    const p = operator(h, domain, MAIL_HOSTS);
    if (p) providers.add(p);
    else unknown.push(h);
  }
  return { kind: "hosts", providers: [...providers], unknown };
}

/** Who serves the domain's DNS, from its NS hosts: usually one provider, sometimes two for resilience. */
export function readDnsHosts(
  ns: readonly string[],
  domain: string,
): { providers: string[]; unknown: string[] } {
  const providers = new Set<string>();
  const unknown: string[] = [];
  for (const host of ns) {
    const p = operator(host, domain, DNS_HOSTS);
    if (p) providers.add(p);
    else unknown.push(nameKey(host));
  }
  return { providers: [...providers], unknown };
}

// ---- CAA and certificate authorities ---------------------------------------------------------------------------

export type CaaPolicy = { issue: string[]; issuewild: string[]; iodef: string[] };

/** CAA records read into who may issue. An empty value (";") lists no CA: nobody may. */
export function readCaa(records: readonly string[]): CaaPolicy {
  const policy: CaaPolicy = { issue: [], issuewild: [], iodef: [] };
  for (const data of records) {
    const [, tag, value] = /^\d+\s+(\S+)\s+"?(.*?)"?$/.exec(data.trim()) ?? [];
    const t = tag?.toLowerCase();
    if ((t !== "issue" && t !== "issuewild" && t !== "iodef") || value === undefined) continue;
    if (t === "iodef") policy.iodef.push(value);
    else policy[t].push(nameKey(value.split(";")[0] ?? ""));
  }
  return policy;
}

/** Certificate authorities by what their issuer names contain, with the domains a CAA rule names them by. */
const CAS: readonly { match: RegExp; name: string; caa: string[] }[] = [
  { match: /let'?s ?encrypt|\bISRG\b/i, name: "Let's Encrypt", caa: ["letsencrypt.org"] },
  { match: /google trust services/i, name: "Google Trust Services", caa: ["pki.goog"] },
  {
    match: /digicert|thawte|geotrust|rapidssl|cloudflare inc (?:ecc|rsa) ca/i,
    name: "DigiCert",
    caa: ["digicert.com", "thawte.com", "geotrust.com", "rapidssl.com", "symantec.com"],
  },
  { match: /zerossl/i, name: "ZeroSSL", caa: ["sectigo.com", "zerossl.com"] },
  {
    match: /sectigo|comodo|usertrust/i,
    name: "Sectigo",
    caa: ["sectigo.com", "comodoca.com", "comodo.com", "usertrust.com", "trust-provider.com"],
  },
  { match: /globalsign/i, name: "GlobalSign", caa: ["globalsign.com"] },
  {
    match: /amazon/i,
    name: "Amazon",
    caa: ["amazon.com", "amazontrust.com", "awstrust.com", "amazonaws.com"],
  },
  { match: /go ?daddy|starfield/i, name: "GoDaddy", caa: ["godaddy.com", "starfieldtech.com"] },
  { match: /ssl\.com|ssl corporation/i, name: "SSL.com", caa: ["ssl.com"] },
  { match: /entrust/i, name: "Entrust", caa: ["entrust.net", "affirmtrust.com"] },
  { match: /buypass/i, name: "Buypass", caa: ["buypass.com", "buypass.no"] },
  { match: /harica/i, name: "HARICA", caa: ["harica.gr"] },
  { match: /actalis/i, name: "Actalis", caa: ["actalis.it"] },
  { match: /certum/i, name: "Certum", caa: ["certum.pl"] },
  { match: /emudhra|emsign/i, name: "eMudhra", caa: ["emsign.com"] },
];

/** An issuer as people name it: the CA if known, else the organization (O=) in its distinguished name. */
export function issuerName(issuer: string): string {
  return (
    caOf(issuer)?.name ??
    /(?:^|,\s*)O=("[^"]*"|[^,]+)/.exec(issuer)?.[1]?.replace(/^"|"$/g, "").trim() ??
    /(?:^|,\s*)CN=([^,]+)/.exec(issuer)?.[1]?.trim() ??
    issuer
  );
}

/** The CA behind an issuer name, or undefined when it is not one this knows. */
export function caOf(issuer: string): { name: string; caa: string[] } | undefined {
  return CAS.find((ca) => ca.match.test(issuer));
}

/** Certificates within their dates now. */
const inDate = (certs: readonly Certificate[], now: number) =>
  certs.filter((c) => certificateWindow(c, now) === "valid");

/** The CAs that issued the certificates in date now, by name, each once. */
export function issuingCas(certs: readonly Certificate[], now = Date.now()): string[] {
  return [...new Set(inDate(certs, now).map((c) => issuerName(c.issuer)))];
}

// ---- Findings and facts ----------------------------------------------------------------------------------------

export type Source = "DNS" | "RDAP" | "RIPEstat" | "CT";

/** "ok" agrees or holds; "note" is worth knowing; "problem" is broken or risky. */
export type Tone = "ok" | "note" | "problem";

export type Finding = { id: string; tone: Tone; title: string; detail: string; sources: Source[] };

/** What the checks read: each source's answer, or undefined while it has none. */
export type ProbeFacts = {
  domain: string;
  records: Partial<Record<DnsType, string[]>>;
  /** The record types at least one resolver has answered, so a missing record means "none", not "not yet". */
  answered: DnsType[];
  rdap?: Registration;
  networks: Network[];
  certificates?: Certificate[];
};

/** A probe session's sources, ready for the checks. */
export function factsOf(session: ProbeSession): ProbeFacts {
  return {
    domain: session.domain,
    records: recordsOf(session),
    answered: (Object.keys(session.dns) as DnsType[]).filter((type) =>
      Object.values(session.dns[type]).some((r) => r.status === "ready"),
    ),
    rdap: session.rdap.status === "ready" ? session.rdap.data : undefined,
    networks: Object.values(session.networks).flatMap((n) =>
      n.status === "ready" ? [n.data] : [],
    ),
    certificates: session.certificates.status === "ready" ? session.certificates.data : undefined,
  };
}

const list = (items: readonly string[]) =>
  items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** Whether the registry record is for the probed name itself, not a parent it fell back to. */
const ownRecord = (f: ProbeFacts) => f.rdap && nameKey(f.rdap.domain) === f.domain;

function nameserverFinding(f: ProbeFacts): Finding | undefined {
  const live = (f.records.NS ?? []).map(nameKey);
  if (!ownRecord(f) || !live.length || !f.rdap?.nameservers.length) return undefined;
  const registry = f.rdap.nameservers.map(nameKey);
  const missing = registry.filter((ns) => !live.includes(ns));
  const extra = live.filter((ns) => !registry.includes(ns));
  const sources: Source[] = ["RDAP", "DNS"];
  if (!missing.length && !extra.length)
    return {
      id: "nameservers",
      tone: "ok",
      title: "Registry and zone agree on nameservers",
      detail: `The registry delegates to the same ${plural(live.length, "server")} the zone lists.`,
      sources,
    };
  return {
    id: "nameservers",
    tone: "note",
    title: "Registry and zone list different nameservers",
    detail: [
      missing.length ? `Only the registry lists ${list(missing)}.` : "",
      extra.length ? `Only the zone lists ${list(extra)}.` : "",
      "This is common mid-migration; a stale server that still answers can serve old records.",
    ]
      .filter(Boolean)
      .join(" "),
    sources,
  };
}

const HOLD = /(client|server) hold|pending delete|redemption period/i;

function registrationFindings(f: ProbeFacts, now: number): Finding[] {
  if (!ownRecord(f) || !f.rdap) return [];
  const out: Finding[] = [];
  const held = f.rdap.status.filter((s) => HOLD.test(s));
  if (held.length)
    out.push({
      id: "hold",
      tone: "problem",
      title: "The registry has this domain on hold",
      detail: `Status ${list(held)}: a held domain is taken out of DNS and stops resolving.`,
      sources: ["RDAP"],
    });
  const expires = f.rdap.expires ? Date.parse(f.rdap.expires) : NaN;
  if (Number.isFinite(expires)) {
    const days = Math.floor((expires - now) / DAY);
    if (days < 0)
      out.push({
        id: "expiry",
        tone: "problem",
        title: "Registration has expired",
        detail: `It expired ${plural(-days, "day")} ago. Registries keep a grace period before releasing it.`,
        sources: ["RDAP"],
      });
    else if (days <= 30)
      out.push({
        id: "expiry",
        tone: "problem",
        title: `Registration expires in ${plural(days, "day")}`,
        detail:
          "If it is not renewed the domain stops resolving, and later anyone can register it.",
        sources: ["RDAP"],
      });
  }
  return out;
}

/** The CAs a name's in-date certificates come from, split by whether its CAA policy allows them. */
function matchCas(policy: CaaPolicy, certs: readonly Certificate[]) {
  const outside = new Set<string>();
  const unknown = new Set<string>();
  const seen = new Set<string>();
  for (const cert of certs) {
    const ca = caOf(cert.issuer);
    if (!ca) {
      unknown.add(issuerName(cert.issuer));
      continue;
    }
    seen.add(ca.name);
    const wild = cert.names.some((n) => n.startsWith("*."));
    // issuewild governs wildcards when present; otherwise issue does. With no rule that applies, any CA may issue.
    const allowed = wild && policy.issuewild.length ? policy.issuewild : policy.issue;
    if (allowed.length && !allowed.some((d) => ca.caa.includes(d))) outside.add(ca.name);
  }
  return { outside, unknown, seen };
}

/** CAA with no record at all, or with records that set no issuance limit (an iodef alone only says where to report). */
function caaOpen(f: ProbeFacts): Finding | undefined {
  const caa = f.records.CAA;
  // No answer yet is not "no record".
  if (!caa && !f.answered.includes("CAA")) return undefined;
  if (!caa)
    return {
      id: "caa",
      tone: "note",
      title: "No CAA record",
      detail: "Any public certificate authority may issue certificates for this name.",
      sources: ["DNS"],
    };
  const policy = readCaa(caa);
  if (policy.issue.length || policy.issuewild.length) return undefined;
  return {
    id: "caa",
    tone: "note",
    title: "CAA sets no issuance limits",
    detail:
      "The record has no issue or issuewild rule, so any public certificate authority may issue certificates for this name.",
    sources: ["DNS"],
  };
}

function caaFinding(f: ProbeFacts, now: number): Finding | undefined {
  const caa = f.records.CAA;
  const open = caaOpen(f);
  if (open || !caa || !f.certificates) return open;
  // A subdomain's certificate answers to that subdomain's own CAA, or its alias target's, not this one's.
  const own = new Set([f.domain, `*.${f.domain}`]);
  const certs = inDate(f.certificates, now).filter((c) => c.names.some((n) => own.has(nameKey(n))));
  const { outside, unknown, seen } = matchCas(readCaa(caa), certs);
  const sources: Source[] = ["DNS", "CT"];
  const unmatched = unknown.size
    ? ` ${plural(unknown.size, "issuer")} could not be matched to a CA: ${list([...unknown])}.`
    : "";
  if (outside.size)
    return {
      id: "caa",
      tone: "problem",
      title: `CAA does not allow ${list([...outside])}`,
      detail: `In-date certificates for this name come from a CA its CAA record leaves out. CAA is checked at issuance, so the rule may have changed since.${unmatched}`,
      sources,
    };
  if (!seen.size) return undefined;
  return {
    id: "caa",
    tone: "ok",
    title: `CAA allows every CA certifying ${f.domain}`,
    detail: `Its in-date certificates come from ${list([...seen])}, all permitted.${unmatched}`,
    sources,
  };
}

function mailFindings(f: ProbeFacts): Finding[] {
  const txt = (f.records.TXT ?? []).map(readTxt);
  const spf = txt.filter((t) => t.kind === "spf");
  const mail = readMail(f.records.MX ?? [], f.domain);
  const out: Finding[] = [];
  if (spf.length > 1)
    out.push({
      id: "spf",
      tone: "problem",
      title: `${spf.length} SPF records`,
      detail: "A domain may have only one. Receivers treat more as an error and SPF checks fail.",
      sources: ["DNS"],
    });
  else if (spf.length === 1) {
    const read = readSpf(spf[0]?.text ?? "");
    if (read.all?.qualifier === "+")
      out.push({
        id: "spf",
        tone: "problem",
        title: "SPF lets anyone send as this domain",
        detail: "The record ends +all, which passes mail from every server on the internet.",
        sources: ["DNS"],
      });
    else if (read.lookups > 10)
      out.push({
        id: "spf",
        tone: "problem",
        title: "SPF needs too many lookups",
        detail: `The record alone costs ${read.lookups} DNS lookups; receivers stop at 10 and fail the check.`,
        sources: ["DNS"],
      });
  } else if (mail.kind === "hosts" && f.answered.includes("TXT"))
    // A TXT query still loading, or failed everywhere, is not proof there is no SPF record.
    out.push({
      id: "spf",
      tone: "note",
      title: "Receives mail but has no SPF record",
      detail: "Receivers cannot check which servers may send as this domain.",
      sources: ["DNS"],
    });
  return out;
}

function networkFindings(f: ProbeFacts): Finding[] {
  return f.networks.flatMap((n): Finding[] =>
    !n.announced
      ? [
          {
            id: `route-${n.prefix}`,
            tone: "problem",
            title: `${n.prefix} is not announced`,
            detail:
              "No network currently routes to this prefix, so addresses in it are unreachable.",
            sources: ["RIPEstat"],
          },
        ]
      : n.asns.length > 1
        ? [
            {
              id: `route-${n.prefix}`,
              tone: "note",
              title: `${n.prefix} is announced by ${n.asns.length} networks`,
              detail: `${list(n.asns.map((a) => `AS${a.asn}`))} all originate it. Usually deliberate (anycast or a migration), occasionally a hijack.`,
              sources: ["RIPEstat"],
            },
          ]
        : [],
  );
}

const ORDER: Record<Tone, number> = { problem: 0, note: 1, ok: 2 };

/**
 * Every check the sources so far allow, problems first. A check waits silently for the sources it needs. DNSSEC is
 * not among them: the DNS console says it.
 */
export function findings(f: ProbeFacts, now = Date.now()): Finding[] {
  return [
    ...registrationFindings(f, now),
    caaFinding(f, now),
    nameserverFinding(f),
    ...mailFindings(f),
    ...networkFindings(f),
  ]
    .filter((x): x is Finding => !!x)
    .sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

/** A network holder as people say it: RIPEstat's "CLOUDFLARENET - Cloudflare, Inc." is "Cloudflare, Inc.". */
export const holderName = (holder: string) =>
  holder.split(" - ").slice(1).join(" - ").trim() || holder;
