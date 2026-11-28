import { describe, expect, it } from "vitest";
import type { DnsRecord, DnsResult } from "#src/live/probe-model.ts";
import {
  agreement,
  cacheSeconds,
  clock,
  mergeAnswers,
  outcome,
  readRecord,
  recordChange,
  sameForm,
} from "./dns-model";

const rec = (data: string, ttl = 300, type = 1, name = "example.com."): DnsRecord => ({
  name,
  type,
  ttl,
  data,
});
const res = (answers: DnsRecord[], extra: Partial<DnsResult> = {}): DnsResult => ({
  status: 0,
  ad: false,
  answers,
  authority: [],
  ...extra,
});

describe("sameForm", () => {
  it("reads Cloudflare's quoted TXT strings as Google's bare ones", () => {
    expect(sameForm(16, '"v=spf1 -all"')).toBe("v=spf1 -all");
    expect(sameForm(16, '"part one" "part two"')).toBe("part onepart two");
    expect(sameForm(16, "v=spf1 -all")).toBe("v=spf1 -all");
  });
  it("drops a trailing root dot", () => {
    expect(sameForm(2, "ns1.example.com.")).toBe("ns1.example.com");
  });
});

describe("mergeAnswers", () => {
  it("lists each record once with the resolvers that gave it, leaving out signatures", () => {
    const rows = mergeAnswers({
      Cloudflare: res([rec("192.0.2.1", 300), rec("A 13 2 300 …", 300, 46)]),
      Google: res([rec("192.0.2.1", 57, 1, "EXAMPLE.com"), rec("192.0.2.2", 57)]),
    });
    expect(rows.map((r) => [r.data, r.by, r.ttl])).toEqual([
      ["192.0.2.1", ["Cloudflare", "Google"], { Cloudflare: 300, Google: 57 }],
      ["192.0.2.2", ["Google"], { Google: 57 }],
    ]);
  });
});

describe("agreement", () => {
  it("tells a match, a cache-age difference and a real difference apart", () => {
    expect(agreement(res([rec("192.0.2.1")]), res([rec("192.0.2.1")]))).toBe("match");
    expect(agreement(res([rec("192.0.2.1", 300)]), res([rec("192.0.2.1", 12)]))).toBe("ttl");
    expect(agreement(res([rec("192.0.2.1")]), res([rec("192.0.2.9")]))).toBe("differ");
    expect(agreement(res([]), res([], { status: 3 }))).toBe("differ");
    expect(agreement(res([rec('"a"', 300, 16)]), res([rec("a", 300, 16)]))).toBe("match");
  });
});

describe("cacheSeconds and outcome", () => {
  it("uses the shortest answer TTL, or the negative-cache TTL of a no", () => {
    expect(cacheSeconds(res([rec("a", 300), rec("b", 40)]))).toBe(40);
    expect(cacheSeconds(res([], { authority: [rec("soa", 1800, 6)] }))).toBe(1800);
    expect(cacheSeconds(res([]))).toBeUndefined();
  });
  it("says what came back", () => {
    expect(outcome(res([rec("a")]))).toBe("1 record");
    expect(outcome(res([rec("a"), rec("b")]))).toBe("2 records");
    expect(outcome(res([]))).toBe("No records");
    expect(outcome(res([], { status: 3 }))).toBe("NXDOMAIN");
  });
});

describe("readRecord", () => {
  it("reads MX, CAA and SOA into their parts", () => {
    expect(readRecord(15, "10 smtp.google.com.")).toEqual({
      value: "smtp.google.com",
      detail: "priority 10",
    });
    expect(readRecord(257, '0 issue "pki.goog"')).toEqual({
      value: "pki.goog",
      detail: "may issue",
    });
    expect(readRecord(257, '128 issuewild ";"').detail).toBe("may issue wildcards · critical");
    expect(
      readRecord(6, "ns1.google.com. dns-admin.google.com. 1028908002 900 900 1800 60"),
    ).toEqual({
      value: "ns1.google.com",
      detail:
        "admin dns-admin@google.com · serial 1028908002 · refresh 900s · retry 900s · expire 1800s · “no” cached 60s",
    });
  });
  it("leaves anything else as it came", () => {
    expect(readRecord(1, "192.0.2.1")).toEqual({ value: "192.0.2.1" });
  });
});

describe("clock", () => {
  it("shortens seconds", () => {
    expect(clock(45)).toBe("45s");
    expect(clock(300)).toBe("5m 00s");
    expect(clock(7500)).toBe("2h 05m");
    expect(clock(273_600)).toBe("3d 4h");
    expect(clock(-3)).toBe("0s");
  });
});

describe("recordChange", () => {
  it("names the records that came and went, and ignores a TTL that ran down", () => {
    const before = mergeAnswers({ Cloudflare: res([rec("192.0.2.1"), rec("192.0.2.2")]) });
    const after = mergeAnswers({ Cloudflare: res([rec("192.0.2.2", 12), rec("192.0.2.3")]) });
    const change = recordChange(before, after);
    expect(change.added.map((r) => r.data)).toEqual(["192.0.2.3"]);
    expect(change.removed.map((r) => r.data)).toEqual(["192.0.2.1"]);
    expect(
      recordChange(
        before,
        mergeAnswers({ Google: res([rec("192.0.2.1", 5), rec("192.0.2.2", 9)]) }),
      ),
    ).toEqual({
      added: [],
      removed: [],
    });
  });
});
