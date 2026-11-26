/**
 * What the DNS console shows, worked out from the two resolvers' answers with no React in it: what each record type
 * is for, the two answer sets merged into one list that says which resolver gave each record, whether they agree, a
 * record's data read into its parts (an MX host and priority, a CAA rule, an SOA's timers) and what it means, each
 * type's row in a few words, and how long an answer may still be cached.
 */
import { PROVIDERS, type Provider } from "#src/live/probe.ts";
import { readDnsHosts, readMail, readSpf, readTxt } from "#src/live/probe-insights.ts";
import {
  nameKey,
  DNS_TYPES,
  dnsStatus,
  parseHttps,
  RRSIG,
  type DnsRecord,
  type DnsResult,
  type DnsType,
} from "#src/live/probe-model.ts";
import type { Remote } from "#src/store.ts";

/** Each record type's plain name and what it is for, in one sentence. */
export const RECORD_INFO: Record<DnsType, { name: string; what: string }> = {
  A: { name: "IPv4 address", what: "The IPv4 addresses a browser connects to for this name." },
  AAAA: {
    name: "IPv6 address",
    what: "The IPv6 addresses for this name. A browser with IPv6 tries these first and falls back to IPv4 quickly (Happy Eyeballs).",
  },
  CNAME: {
    name: "Alias",
    what: "This name is an alias for another; resolvers follow the chain to the name that holds the records.",
  },
  NS: {
    name: "Name servers",
    what: "The zone’s authoritative servers: the ones a resolver asks for the real answer.",
  },
  MX: {
    name: "Mail servers",
    what: "Where email for this name is delivered, the lowest priority number tried first.",
  },
  TXT: {
    name: "Text",
    what: "Free-form strings, mostly proofs of ownership for other services and email policy such as SPF.",
  },
  CAA: {
    name: "Certificate rules",
    what: "Which certificate authorities may issue certificates for this name. With none, any public CA may.",
  },
  SOA: {
    name: "Zone authority",
    what: "The zone’s start of authority: its primary server, admin contact, serial number and cache timers.",
  },
  HTTPS: {
    name: "Connection hints",
    what: "Hints a browser reads before connecting: the protocols on offer (ALPN, such as h3 for HTTP/3), address hints and keys for Encrypted ClientHello.",
  },
};

/** A record from either resolver, once: which resolvers gave it, and the TTL each gave. */
export type MergedRecord = {
  key: string;
  name: string;
  type: number;
  data: string;
  by: Provider[];
  ttl: Partial<Record<Provider, number>>;
};

/** A record's data in one form for both resolvers: Cloudflare quotes TXT strings and Google does not. */
export function sameForm(type: number, data: string): string {
  if (type === DNS_TYPES.TXT) {
    const parts = [...data.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
    return parts.length ? parts.join("") : data;
  }
  return data.replace(/\.$/, "");
}

/** The records that count: not the RRSIG signatures DNSSEC adds. */
const shown = (rows: DnsRecord[]) => rows.filter((row) => row.type !== RRSIG);

/** Both resolvers' answers as one list, Cloudflare's order first, each record once. */
export function mergeAnswers(results: Partial<Record<Provider, DnsResult>>): MergedRecord[] {
  const merged = new Map<string, MergedRecord>();
  for (const [provider, result] of Object.entries(results) as [Provider, DnsResult][])
    for (const row of shown(result.answers)) {
      const data = sameForm(row.type, row.data);
      const key = `${row.type}|${nameKey(row.name)}|${data}`;
      const known = merged.get(key) ?? {
        key,
        name: nameKey(row.name),
        type: row.type,
        data,
        by: [],
        ttl: {},
      };
      if (!known.by.includes(provider)) known.by.push(provider);
      known.ttl[provider] ??= row.ttl;
      merged.set(key, known);
    }
  return [...merged.values()];
}

/**
 * How the two answers compare: the same records with the same TTLs ("match"), the same records cached for different
 * times ("ttl"), or different records or response codes ("differ").
 */
export type Agreement = "match" | "ttl" | "differ";

export function agreement(a: DnsResult, b: DnsResult): Agreement {
  if (a.status !== b.status) return "differ";
  const rows = mergeAnswers({ Cloudflare: a, Google: b });
  if (rows.some((row) => row.by.length < 2)) return "differ";
  return rows.every((row) => row.ttl.Cloudflare === row.ttl.Google) ? "match" : "ttl";
}

/** The seconds an answer may be cached for: its shortest TTL, or the negative-cache TTL of a "no". */
export function cacheSeconds(result: DnsResult): number | undefined {
  const answers = shown(result.answers);
  const pool = answers.length ? answers : result.authority;
  if (!pool.length) return undefined;
  return Math.min(...pool.map((row) => row.ttl));
}

/** A response's outcome in a word: how many records, or why there were none. */
export function outcome(result: DnsResult): string {
  const count = shown(result.answers).length;
  if (count) return count === 1 ? "1 record" : `${count} records`;
  return result.status === 0 ? "No records" : dnsStatus(result.status);
}

const CAA_TAG: Record<string, string> = {
  issue: "may issue",
  issuewild: "may issue wildcards",
  iodef: "report problems to",
  issuemail: "may issue S/MIME",
};

/** A record's data as its main value and the detail beside it. */
export function readRecord(type: number, data: string): { value: string; detail?: string } {
  if (type === DNS_TYPES.MX) {
    const [, priority, host] = /^(\d+)\s+(\S+)$/.exec(data) ?? [];
    if (priority && host) return { value: host.replace(/\.$/, ""), detail: `priority ${priority}` };
  }
  if (type === DNS_TYPES.CAA) {
    const [, flags, tag, value] = /^(\d+)\s+(\S+)\s+"?(.*?)"?$/.exec(data) ?? [];
    if (flags && tag) {
      const rule = CAA_TAG[tag.toLowerCase()] ?? tag;
      return {
        value: value || ";",
        detail: `${rule}${Number(flags) & 128 ? " · critical" : ""}`,
      };
    }
  }
  if (type === DNS_TYPES.SOA) {
    const [, primary, mailbox, serial, refresh, retry, expire, negative] =
      /^(\S+)\s+(\S+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/.exec(data) ?? [];
    if (primary && mailbox) {
      const admin = mailbox
        .replace(/\.$/, "")
        .replace(/^((?:[^.\\]|\\.)*)\./, "$1@")
        .replace(/\\\./g, ".");
      return {
        value: primary.replace(/\.$/, ""),
        detail: `admin ${admin} · serial ${serial} · refresh ${refresh}s · retry ${retry}s · expire ${expire}s · “no” cached ${negative}s`,
      };
    }
  }
  if (type === DNS_TYPES.TXT) return { value: data };
  return { value: data.replace(/\.$/, "") };
}

/** Seconds as a short clock: 45s, 5m 00s, 2h 05m, 3d 4h. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  if (s < 86_400)
    return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
  return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
}

/** What changed between two answers for one type: records that appeared and records that went, TTLs aside. */
export function recordChange(
  before: readonly MergedRecord[],
  after: readonly MergedRecord[],
): { added: MergedRecord[]; removed: MergedRecord[] } {
  const was = new Set(before.map((r) => r.key));
  const now = new Set(after.map((r) => r.key));
  return {
    added: after.filter((r) => !was.has(r.key)),
    removed: before.filter((r) => !now.has(r.key)),
  };
}

/** A record type's name by its number, for records of another type in an answer (a CNAME in an A answer). */
export const TYPE_NAME: Record<number, string> = Object.fromEntries(
  Object.entries(DNS_TYPES).map(([name, n]) => [n, name]),
);

/** When each answer arrived, so its cache time can run down from then. Keyed by the answer itself. */
const arrived = new WeakMap<DnsResult, number>();
const arrivedAt = (r: DnsResult) => {
  let at = arrived.get(r);
  if (at === undefined) arrived.set(r, (at = Date.now()));
  return at;
};

/** Seconds of cache left on an answer, and the TTL it started from. */
export function cacheLeft(r: DnsResult, now: number): { left: number; ttl: number } | undefined {
  const ttl = cacheSeconds(r);
  return ttl === undefined ? undefined : { ttl, left: ttl - (now - arrivedAt(r)) / 1000 };
}

export type Pair = Record<Provider, Remote<DnsResult>>;

/** Seconds until the sooner of a pair's answers may no longer be cached, once both are in. */
export function expiresIn(pair: Pair, now: number): number | undefined {
  const left = PROVIDERS.flatMap((p) => {
    const r = pair[p];
    const c = r.status === "ready" ? cacheLeft(r.data, now) : undefined;
    return c ? [c.left] : [];
  });
  return left.length ? Math.min(...left) : undefined;
}

/** A record type's state across both resolvers. */
export type TypeRow = {
  type: DnsType;
  /** Both answered, either still out, either failed, or not asked. */
  state: "ready" | "loading" | "failed" | "idle";
  agree?: Agreement;
  /** Both answers as one list, aliases first, then (where they differ) the records only one resolver gave. */
  records: MergedRecord[];
  /** Whether the resolvers gave different record sets, so each record says who gave it. */
  split: boolean;
  /** The response code both gave when there are no records (NOERROR, NXDOMAIN, …). */
  status?: number;
  /** How many of the two resolvers set AD. */
  ad: number;
};

const readyOf = (pair: Pair) =>
  Object.fromEntries(
    PROVIDERS.flatMap((p) => (pair[p].status === "ready" ? [[p, pair[p].data]] : [])),
  ) as Partial<Record<Provider, DnsResult>>;

export function rowOf(type: DnsType, pair: Pair): TypeRow {
  const ready = readyOf(pair);
  const states = PROVIDERS.map((p) => pair[p].status);
  const state = states.includes("loading")
    ? "loading"
    : states.includes("failed")
      ? "failed"
      : states.includes("idle")
        ? "idle"
        : "ready";
  const merged = mergeAnswers(ready);
  const split = Object.keys(ready).length === 2 && merged.some((r) => r.by.length < 2);
  const rank = (r: MergedRecord) => (r.type === DNS_TYPES.CNAME ? 0 : split ? r.by.length : 1);
  // TXT: the records that decode (SPF, DMARC, a named service's token) before opaque strings.
  const txtRank = (r: MergedRecord) =>
    r.type === DNS_TYPES.TXT && readTxt(r.data).kind === "other" ? 1 : 0;
  return {
    type,
    state,
    agree: ready.Cloudflare && ready.Google ? agreement(ready.Cloudflare, ready.Google) : undefined,
    records: [...merged].sort((a, b) => rank(a) - rank(b) || txtRank(a) - txtRank(b)),
    split,
    status: Object.values(ready)[0]?.status,
    ad: Object.values(ready).filter((r) => r.ad).length,
  };
}

/** What a row with no records says instead. */
export const noRecords = (row: TypeRow) =>
  row.state === "loading"
    ? "asking both resolvers…"
    : row.state === "failed" && !row.records.length
      ? "no answer"
      : row.state === "idle"
        ? "not asked"
        : row.status === 3
          ? "name does not exist"
          : row.status && row.status !== 0
            ? dnsStatus(row.status)
            : `no ${row.type} record`;

export const rowLabel = (row: TypeRow) =>
  [
    `${row.type}, ${RECORD_INFO[row.type].name}`,
    row.records.length
      ? `${row.records.length} ${row.records.length === 1 ? "record" : "records"}`
      : noRecords(row),
    row.agree === "differ"
      ? "resolvers differ"
      : row.agree
        ? "resolvers agree"
        : row.state === "failed"
          ? "a resolver failed"
          : undefined,
    row.ad === 2 ? "DNSSEC validated" : row.ad === 1 ? "validated by one resolver" : undefined,
  ]
    .filter(Boolean)
    .join(", ");

/** A record in a few characters, for the row: MX with its priority, an alias as an arrow, HTTPS as its protocols. */
export function brief(row: MergedRecord): string {
  if (row.type === DNS_TYPES.CNAME) return `→ ${row.data}`;
  if (row.type === DNS_TYPES.MX) {
    const read = readRecord(DNS_TYPES.MX, row.data);
    return `${read.detail?.replace("priority ", "") ?? ""} ${read.value}`.trim();
  }
  if (row.type === DNS_TYPES.HTTPS) {
    const https = parseHttps(row.data);
    if (!https.decoded) return row.data;
    return [...https.alpn, https.ech ? "ECH" : ""].filter(Boolean).join(" ") || "no ALPN";
  }
  if (row.type === DNS_TYPES.CAA) {
    const read = readRecord(DNS_TYPES.CAA, row.data);
    return `${read.value} ${read.detail?.split(" · ")[0] ?? ""}`.trim();
  }
  if (row.type === DNS_TYPES.TXT) {
    const txt = readTxt(row.data);
    return txt.kind === "verification"
      ? `${txt.service} token`
      : txt.kind === "other"
        ? txt.text
        : txt.kind.toUpperCase();
  }
  return readRecord(row.type, row.data).value;
}

const DMARC_POLICY: Record<string, string> = {
  reject: "mail that fails is rejected",
  quarantine: "mail that fails goes to spam",
  none: "failures are only reported",
};

/** What a record says about the domain, decoded: who runs a mail or name server, what a TXT record is for. */
export function meaning(r: MergedRecord, domain: string): string | undefined {
  if (r.type === DNS_TYPES.MX) {
    const mail = readMail([r.data], domain);
    return mail.kind === "null"
      ? "Null MX: this domain takes no mail"
      : mail.kind === "hosts"
        ? mail.providers[0]
        : undefined;
  }
  if (r.type === DNS_TYPES.NS) return readDnsHosts([r.data], domain).providers[0];
  if (r.type !== DNS_TYPES.TXT) return undefined;
  const txt = readTxt(r.data);
  if (txt.kind === "verification")
    return `Proves ownership to ${txt.service}${txt.guessed ? " (named in the token)" : ""}`;
  if (txt.kind === "dkim") return "DKIM public key";
  if (txt.kind === "dmarc") {
    const p = /(?:^|;)\s*p=([a-z]+)/i.exec(txt.text)?.[1]?.toLowerCase();
    return `DMARC: ${(p && DMARC_POLICY[p]) ?? "policy not set"}`;
  }
  if (txt.kind !== "spf") return undefined;
  const spf = readSpf(txt.text);
  const via = spf.includes.map((i) => i.sender ?? i.domain);
  return [
    via.length ? `SPF: sends through ${[...new Set(via)].join(", ")}` : "SPF",
    spf.redirect ? `uses ${spf.redirect}'s policy` : undefined,
    spf.all?.meaning,
  ]
    .filter(Boolean)
    .join("; ");
}

/** What the comparison means, in a sentence. */
export function verdict(row: TypeRow, pair: Pair): { tone?: "flag" | "ok"; text: string } {
  const cf = pair.Cloudflare;
  const g = pair.Google;
  if (cf.status !== "ready" || g.status !== "ready")
    return row.state === "failed"
      ? { tone: "flag", text: "One resolver did not answer, so there is nothing to compare yet." }
      : { text: "Waiting for both answers." };
  const a = cf.data;
  const b = g.data;
  if (a.status !== b.status)
    return {
      tone: "flag",
      text: `The resolvers disagree on the outcome: Cloudflare said ${dnsStatus(a.status)}, Google said ${dnsStatus(b.status)}.`,
    };
  if (!row.records.length)
    return a.status === 3
      ? { text: "Both say this name does not exist (NXDOMAIN)." }
      : a.status === 0
        ? { text: `Both resolvers agree: this name has no ${row.type} record.` }
        : { tone: "flag", text: `Both answered ${dnsStatus(a.status)}.` };
  if (row.agree === "match")
    return { tone: "ok", text: "Same records from both resolvers, down to the cache time." };
  if (row.agree === "ttl")
    return {
      tone: "ok",
      text: "Same records from both. The cache times differ because each resolver fetched them at a different moment.",
    };
  const only = (p: Provider) =>
    row.records.filter((r) => r.by.length === 1 && r.by[0] === p).length;
  const n = (k: number) => (k === 1 ? "1 record" : `${k} records`);
  return {
    tone: "flag",
    text: `Different answers: ${n(only("Cloudflare"))} only from Cloudflare, ${n(only("Google"))} only from Google. ${
      row.type === "A" || row.type === "AAAA" || row.type === "HTTPS"
        ? "Big sites hand out addresses by where the question comes from, and each resolver asks from its own place."
        : "One resolver can still hold an older copy that has not expired yet."
    }`,
  };
}

/** How far the answered types were validated: by both resolvers for every type, for none, or for some. */
export function dnssecOf(answered: readonly TypeRow[]): "all" | "none" | "some" | undefined {
  if (!answered.length) return undefined;
  const ad = answered.reduce((n, r) => n + r.ad, 0);
  return ad === 0 ? "none" : ad === answered.length * 2 ? "all" : "some";
}

/** The line under a record in an open row: whose it is when it isn't this name's, what it means, its detail. */
export function recordNote(r: MergedRecord, type: DnsType, domain: string): string {
  const other = r.type !== DNS_TYPES[type];
  return [
    r.type === DNS_TYPES.HTTPS
      ? undefined
      : r.type === DNS_TYPES.CNAME
        ? `${r.name} is an alias of this name`
        : other
          ? `${TYPE_NAME[r.type] ?? `TYPE${r.type}`} for ${r.name}`
          : r.name !== domain
            ? `for ${r.name}`
            : undefined,
    other ? undefined : meaning(r, domain),
    readRecord(r.type, r.data).detail,
  ]
    .filter(Boolean)
    .join(" · ");
}
