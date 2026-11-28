/** The certificates' timeline: what it spans, and each certificate's tone. */
import { describe, expect, it } from "vitest";
import type { Certificate } from "#src/live/probe-model.ts";
import { certTimeline, certTone } from "./certs";

const cert = (id: string, before: string, after: string): Certificate => ({
  id,
  issuer: "Test CA",
  before,
  after,
  names: [],
  revoked: false,
});

describe("certTimeline", () => {
  const now = Date.parse("2026-06-01T00:00:00Z");
  it("spans every certificate and now, newest first", () => {
    const line = certTimeline(
      [
        cert("old", "2025-01-01T00:00:00Z", "2025-04-01T00:00:00Z"),
        cert("new", "2026-05-01T00:00:00Z", "2026-06-20T00:00:00Z"),
        cert("bad", "not a date", "2026-01-01"),
      ],
      now,
    );
    expect(line.rows.map((r) => r.cert.id)).toEqual(["new", "old"]);
    expect(line.rows[1]?.start).toBe(0);
    expect(line.unreadable).toBe(1);
    expect(line.now).toBeGreaterThan(0.9);
    expect(line.rows[0]?.tone).toBe("soon");
    expect(line.rows[1]?.tone).toBe("expired");
  });
  it("says expiring soon only within 30 days", () => {
    expect(certTone(cert("a", "2026-05-01T00:00:00Z", "2026-08-01T00:00:00Z"), now)).toBe("valid");
    expect(certTone(cert("b", "2026-07-01T00:00:00Z", "2026-09-01T00:00:00Z"), now)).toBe(
      "not-yet",
    );
  });
});
