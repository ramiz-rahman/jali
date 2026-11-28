/** Decoding and cross-source checks, on record data shaped like the public resolvers' answers. */
import type { Certificate, Network, Registration } from "./probe-model";
import {
  caOf,
  issuerName,
  findings,
  readCaa,
  readDnsHosts,
  readMail,
  readSpf,
  readTxt,
  txtText,
  type ProbeFacts,
} from "./probe-insights";

const NOW = Date.parse("2026-11-26T00:00:00Z");

const cert = (
  issuer: string,
  names = ["example.com"],
  after = "2027-02-01T00:00:00Z",
): Certificate => ({
  id: issuer + names.join(),
  issuer,
  before: "2026-10-01T00:00:00Z",
  after,
  names,
  revoked: false,
});

const rdap = (over: Partial<Registration> = {}): Registration => ({
  domain: "EXAMPLE.COM",
  registrar: "Example Registrar, Inc.",
  created: "2009-02-17T22:07:54Z",
  expires: "2027-02-17T22:07:54Z",
  status: ["client transfer prohibited"],
  nameservers: ["NS1.EXAMPLE-DNS.NET", "NS2.EXAMPLE-DNS.NET"],
  ...over,
});

const facts = (over: Partial<ProbeFacts> = {}): ProbeFacts => ({
  domain: "example.com",
  records: {},
  answered: ["A", "AAAA", "CNAME", "NS", "MX", "TXT", "CAA", "SOA", "HTTPS"],
  networks: [],
  ...over,
});

describe("TXT records", () => {
  it("joins Cloudflare's quoted strings and keeps Google's bare text", () => {
    expect(txtText('"v=spf1 include:_spf.google.com " "~all"')).toBe(
      "v=spf1 include:_spf.google.com ~all",
    );
    expect(txtText("google-site-verification=abc")).toBe("google-site-verification=abc");
  });

  it("names email policy and the services that tokens prove the domain to", () => {
    expect(readTxt("v=spf1 -all").kind).toBe("spf");
    expect(readTxt("v=DMARC1; p=reject").kind).toBe("dmarc");
    expect(readTxt("google-site-verification=abc")).toMatchObject({
      kind: "verification",
      service: "Google",
    });
    expect(readTxt("MS=ms12345678")).toMatchObject({ service: "Microsoft 365" });
    expect(readTxt("stripe-verification=1f2e")).toEqual({
      kind: "verification",
      service: "Stripe",
      text: "stripe-verification=1f2e",
    });
  });

  it("reads an unknown token's service from its own name, and says it guessed", () => {
    expect(readTxt("acme-widgets-domain-verification=xyz")).toMatchObject({
      kind: "verification",
      service: "Acme Widgets",
      guessed: true,
    });
    expect(readTxt("some free text").kind).toBe("other");
  });
});

describe("SPF", () => {
  it("lists includes with the sender behind each, and what all means", () => {
    const spf = readSpf(
      "v=spf1 ip4:192.0.2.0/24 include:_spf.google.com include:sendgrid.net include:spf.unknown.example ~all",
    );
    expect(spf.includes).toEqual([
      { domain: "_spf.google.com", sender: "Google Workspace" },
      { domain: "sendgrid.net", sender: "SendGrid" },
      { domain: "spf.unknown.example", sender: undefined },
    ]);
    expect(spf.all?.qualifier).toBe("~");
    expect(spf.lookups).toBe(3);
  });
});

describe("mail and DNS hosts", () => {
  it("names the mail provider, a null MX, and the domain's own servers", () => {
    expect(
      readMail(["1 aspmx.l.google.com.", "5 alt1.aspmx.l.google.com."], "example.com"),
    ).toEqual({
      kind: "hosts",
      providers: ["Google Workspace"],
      unknown: [],
    });
    expect(readMail(["0 ."], "example.com")).toEqual({ kind: "null" });
    expect(readMail(["10 mx.example.com."], "example.com")).toMatchObject({
      providers: ["Self-hosted"],
    });
    expect(readMail(["10 mx.elsewhere.example."], "example.com")).toMatchObject({
      providers: [],
      unknown: ["mx.elsewhere.example"],
    });
  });

  it("names DNS providers, including Route 53's numbered hosts", () => {
    expect(
      readDnsHosts(["ns-1.awsdns-01.org.", "ns3.cloudflare.com."], "example.com").providers,
    ).toEqual(["Amazon Route 53", "Cloudflare"]);
    // cloudflare.com's own servers are Cloudflare, not "self-hosted".
    expect(readDnsHosts(["ns3.cloudflare.com"], "cloudflare.com").providers).toEqual([
      "Cloudflare",
    ]);
  });
});

describe("CAA and CAs", () => {
  it("reads who may issue, wildcard rules and an empty rule", () => {
    expect(
      readCaa([
        '0 issue "letsencrypt.org; validationmethods=dns-01"',
        '0 issuewild ";"',
        '0 iodef "mailto:x@example.com"',
      ]),
    ).toEqual({ issue: ["letsencrypt.org"], issuewild: [""], iodef: ["mailto:x@example.com"] });
  });

  it("matches issuer names to the CA a CAA rule names", () => {
    expect(caOf("C=US, O=Let's Encrypt, CN=R11")?.caa).toContain("letsencrypt.org");
    expect(caOf("C=US, O=Google Trust Services, CN=WE1")?.caa).toContain("pki.goog");
    expect(caOf("C=US, O=Cloudflare, Inc., CN=Cloudflare Inc ECC CA-3")?.name).toBe("DigiCert");
    expect(caOf("C=AT, O=ZeroSSL, CN=ZeroSSL RSA Domain Secure Site CA")?.name).toBe("ZeroSSL");
    expect(caOf("CN=Some Private CA")).toBeUndefined();
    expect(issuerName("C=XX, O=Example Trust Ltd, CN=Example DV CA")).toBe("Example Trust Ltd");
    expect(issuerName("CN=Some Private CA")).toBe("Some Private CA");
  });
});

describe("cross-source findings", () => {
  it("passes CAA when every in-date certificate's CA is allowed", () => {
    const out = findings(
      facts({
        records: { CAA: ['0 issue "letsencrypt.org"', '0 issue "pki.goog"'] },
        certificates: [cert("O=Let's Encrypt, CN=R11"), cert("O=Google Trust Services, CN=WE1")],
      }),
      NOW,
    );
    expect(out.find((f) => f.id === "caa")).toMatchObject({ tone: "ok" });
  });

  it("flags an in-date certificate from a CA that CAA leaves out, but ignores expired ones", () => {
    const out = findings(
      facts({
        records: { CAA: ['0 issue "letsencrypt.org"'] },
        certificates: [
          cert("O=Let's Encrypt, CN=R11"),
          cert("O=DigiCert Inc, CN=DigiCert TLS RSA SHA256 2020 CA1"),
          cert("O=Sectigo Limited, CN=Sectigo RSA", ["example.com"], "2025-01-01T00:00:00Z"),
        ],
      }),
      NOW,
    );
    expect(out[0]).toMatchObject({
      id: "caa",
      tone: "problem",
      title: "CAA does not allow DigiCert",
    });
  });

  it("leaves subdomain certificates to their own CAA", () => {
    const out = findings(
      facts({
        records: { CAA: ['0 issue "letsencrypt.org"'] },
        certificates: [
          cert("O=Let's Encrypt"),
          cert("O=Amazon, CN=Amazon RSA 2048 M04", ["link.example.com"]),
        ],
      }),
      NOW,
    );
    expect(out.find((f) => f.id === "caa")?.tone).toBe("ok");
  });

  it("uses issuewild for wildcard certificates", () => {
    const out = findings(
      facts({
        records: { CAA: ['0 issue "letsencrypt.org"', '0 issuewild "digicert.com"'] },
        certificates: [cert("O=DigiCert Inc", ["*.example.com"])],
      }),
      NOW,
    );
    expect(out.find((f) => f.id === "caa")?.tone).toBe("ok");
  });

  it("treats a missing issue rule as unrestricted, but an empty one as nobody", () => {
    const iodefOnly = findings(
      facts({
        records: { CAA: ['0 iodef "mailto:x@example.com"'] },
        certificates: [cert("O=Let's Encrypt, CN=R11")],
      }),
      NOW,
    );
    expect(iodefOnly.find((f) => f.id === "caa")).toMatchObject({
      tone: "note",
      title: "CAA sets no issuance limits",
    });
    const wildOnly = findings(
      facts({
        records: { CAA: ['0 issuewild "digicert.com"'] },
        certificates: [cert("O=Let's Encrypt, CN=R11")],
      }),
      NOW,
    );
    expect(wildOnly.find((f) => f.id === "caa")?.tone).toBe("ok");
    const nobody = findings(
      facts({
        records: { CAA: ['0 issue ";"'] },
        certificates: [cert("O=Let's Encrypt, CN=R11")],
      }),
      NOW,
    );
    expect(nobody.find((f) => f.id === "caa")?.tone).toBe("problem");
  });

  it("says when there is no CAA, but only once the CAA query has answered", () => {
    expect(findings(facts({ answered: [] }), NOW).find((f) => f.id === "caa")).toBeUndefined();
    expect(findings(facts(), NOW).find((f) => f.id === "caa")?.tone).toBe("note");
  });

  it("compares the registry's nameservers with the zone's, only for the name's own record", () => {
    const ns = ["ns1.example-dns.net.", "ns2.example-dns.net."];
    expect(
      findings(facts({ rdap: rdap(), records: { NS: ns } }), NOW).find(
        (f) => f.id === "nameservers",
      )?.tone,
    ).toBe("ok");
    const moved = findings(
      facts({ rdap: rdap(), records: { NS: ["ns1.example-dns.net", "ns9.other.net"] } }),
      NOW,
    );
    expect(moved.find((f) => f.id === "nameservers")?.detail).toContain(
      "Only the zone lists ns9.other.net",
    );
    const parent = facts({
      domain: "www.example.com",
      rdap: rdap(),
      records: { NS: ["x.other.net"] },
    });
    expect(findings(parent, NOW).find((f) => f.id === "nameservers")).toBeUndefined();
  });

  it("flags a registration about to expire or on hold, problems first", () => {
    const out = findings(
      facts({
        rdap: rdap({ expires: "2026-12-06T00:00:00Z", status: ["client hold"] }),
      }),
      NOW,
    );
    expect(
      out
        .slice(0, 2)
        .map((f) => f.id)
        .sort(),
    ).toEqual(["expiry", "hold"]);
    expect(out.find((f) => f.id === "expiry")?.title).toBe("Registration expires in 10 days");
  });

  it("checks SPF: two records, +all, and mail with none", () => {
    const two = findings(facts({ records: { TXT: ["v=spf1 -all", "v=spf1 ~all"] } }), NOW);
    expect(two.find((f) => f.id === "spf")).toMatchObject({
      tone: "problem",
      title: "2 SPF records",
    });
    const open = findings(facts({ records: { TXT: ["v=spf1 +all"] } }), NOW);
    expect(open.find((f) => f.id === "spf")?.tone).toBe("problem");
    const none = findings(facts({ records: { MX: ["10 mx.example.com."] } }), NOW);
    expect(none.find((f) => f.id === "spf")?.tone).toBe("note");
    const unanswered = findings(
      facts({ records: { MX: ["10 mx.example.com."] }, answered: ["MX"] }),
      NOW,
    );
    expect(unanswered.find((f) => f.id === "spf")).toBeUndefined();
  });

  it("notes a prefix with several origins and flags one not announced", () => {
    const networks: Network[] = [
      {
        prefix: "192.0.2.0/24",
        announced: true,
        asns: [
          { asn: 64500, holder: "A" },
          { asn: 64501, holder: "B" },
        ],
      },
      { prefix: "198.51.100.0/24", announced: false, asns: [] },
    ];
    const out = findings(facts({ networks }), NOW);
    expect(out.filter((f) => f.id.startsWith("route-")).map((f) => f.tone)).toEqual([
      "problem",
      "note",
    ]);
  });
});
