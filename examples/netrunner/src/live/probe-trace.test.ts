/** The trace's branches and readouts, from a hand-built probe session. */
import { IDLE, LOADING, type Remote } from "#src/store.ts";
import type { ProbeSession } from "./probe";
import type { DnsResult, DnsType } from "./probe-model";
import { readoutOf, readStatus, traceOf, type TraceId } from "./probe-trace";

const NOW = Date.parse("2026-11-26T00:00:00Z");
const DOMAIN = "example.com";

const TYPE: Record<DnsType, number> = {
  A: 1,
  AAAA: 28,
  CNAME: 5,
  NS: 2,
  MX: 15,
  TXT: 16,
  CAA: 257,
  SOA: 6,
  HTTPS: 65,
};

const answer = (type: DnsType, ...data: string[]): Remote<DnsResult> => ({
  status: "ready",
  data: {
    status: 0,
    ad: false,
    answers: data.map((d) => ({ name: `${DOMAIN}.`, type: TYPE[type], ttl: 300, data: d })),
    authority: [],
  },
});

function session(
  over: Partial<Record<DnsType, Remote<DnsResult>>> = {},
  rest: Partial<ProbeSession> = {},
): ProbeSession {
  const dns = Object.fromEntries(
    (Object.keys(TYPE) as DnsType[]).map((t) => {
      const r = over[t] ?? answer(t);
      return [t, { Cloudflare: r, Google: r }];
    }),
  ) as ProbeSession["dns"];
  return {
    domain: DOMAIN,
    startedAt: "2026-11-26T00:00:00Z",
    dns,
    rdap: IDLE,
    certificates: IDLE,
    networks: {},
    ...rest,
  };
}

const byId = (s: ProbeSession) =>
  Object.fromEntries(traceOf(s, NOW).map((n) => [n.id, n])) as Record<
    TraceId,
    ReturnType<typeof traceOf>[number]
  >;

describe("trace branches", () => {
  it("waits while a source is out, and says who it is asking", () => {
    const t = byId(session({ NS: LOADING }, { rdap: LOADING }));
    expect(t.dns).toMatchObject({ state: "loading", source: "Cloudflare + Google" });
    expect(t.registry).toMatchObject({ state: "loading", source: "rdap.org" });
    expect(t.registry.value).toBeUndefined();
  });

  it("reads providers, mail and protocols once the records are in", () => {
    const t = byId(
      session({
        NS: answer("NS", "ns3.cloudflare.com.", "ns4.cloudflare.com."),
        MX: answer("MX", "1 aspmx.l.google.com."),
        HTTPS: answer("HTTPS", "1 . alpn=h3,h2 ech=AEX+"),
        TXT: answer("TXT", '"google-site-verification=a"', '"stripe-verification=b"'),
      }),
    );
    expect(t.dns).toMatchObject({ value: "Cloudflare", detail: "2 name servers" });
    expect(t.mail).toMatchObject({ value: "Google Workspace", detail: "1 mail server" });
    expect(t.web).toMatchObject({ value: "HTTP/3", detail: "Encrypted ClientHello" });
    expect(t.services.value).toBe("Google, Stripe");
  });

  it("says what is missing plainly", () => {
    const t = byId(session());
    expect(t.mail.value).toBe("No mail servers");
    expect(t.web.value).toBe("No HTTPS record");
    expect(t.services.value).toBe("None found");
    expect(t.network.value).toBe("No addresses");
  });

  it("waits for the address lookups, then names the network", () => {
    const withIp = session({ A: answer("A", "192.0.2.1") }, { networks: { "192.0.2.1": LOADING } });
    expect(byId(withIp).network.state).toBe("loading");
    const routed = session(
      { A: answer("A", "192.0.2.1") },
      {
        networks: {
          "192.0.2.1": {
            status: "ready",
            data: {
              prefix: "192.0.2.0/24",
              announced: true,
              asns: [{ asn: 64500, holder: "EXAMPLENET - Example Networks" }],
            },
          },
        },
      },
    );
    expect(byId(routed).network).toMatchObject({
      state: "ready",
      value: "Example Networks",
      detail: "AS64500 · 1 address",
    });
  });

  it("keeps a failed source's reason, and marks the branch a check is about", () => {
    const t = byId(
      session(
        {},
        {
          certificates: { status: "failed", error: "Rate-limited" },
          rdap: {
            status: "ready",
            data: {
              domain: "EXAMPLE.COM",
              registrar: "Registrar Inc.",
              created: "1995-08-14T04:00:00Z",
              expires: "2026-12-01T00:00:00Z",
              status: [],
              nameservers: [],
            },
          },
        },
      ),
    );
    expect(t.certs).toMatchObject({ state: "failed", error: "Rate-limited" });
    expect(t.registry).toMatchObject({
      value: "Registrar Inc.",
      detail: "since 1995",
      tone: "problem",
    });
  });
});

describe("readouts", () => {
  it("puts registry statuses in words", () => {
    expect(
      readStatus([
        "client transfer prohibited",
        "server delete prohibited",
        "server update prohibited",
      ]),
    ).toBe("Transfer, deletion and changes locked");
    expect(readStatus(["active"])).toBe("No locks");
    expect(readStatus(["client hold"])).toBe("client hold");
  });

  it("reads out the registration with its age and time left", () => {
    const s = session(
      {},
      {
        rdap: {
          status: "ready",
          data: {
            domain: "EXAMPLE.COM",
            registrar: "R",
            created: "2016-11-26T00:00:00Z",
            expires: "2027-01-25T00:00:00Z",
            status: ["active"],
            nameservers: ["A.IANA-SERVERS.NET"],
          },
        },
      },
    );
    const rows = Object.fromEntries(
      readoutOf("registry", s, NOW).rows.map((r) => [r.label, r.value]),
    );
    expect(rows.Created).toBe("2016-11-26 · 10 years ago");
    expect(rows.Expires).toBe("2027-01-25 · in 60 days");
    expect(rows["Name servers"]).toBe("a.iana-servers.net");
  });

  it("points DNS-backed branches at their records, and splits SPF out of mail", () => {
    const s = session({
      MX: answer("MX", "10 mx.example.com."),
      TXT: answer("TXT", '"v=spf1 include:_spf.google.com -all"'),
    });
    const mail = readoutOf("mail", s, NOW);
    expect(mail.records).toBe("MX");
    expect(mail.rows.map((r) => [r.label, r.value])).toEqual([
      ["mx.example.com", "Self-hosted · priority 10"],
      ["Sends through", "Google Workspace"],
      ["Anyone else", "mail from anyone else fails"],
    ]);
  });
});
