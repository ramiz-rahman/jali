/** Refs read back into what they name: a packet, a lesson, a loaded scan; anything else reads as nothing. */
import { describe, expect, it } from "vitest";
import { lessonIdOf, packetOf, scanIdOf, scanRef } from "./refs";

describe("reading refs", () => {
  it("reads a packet, whether its number came as a number or as text from a link", () => {
    expect(packetOf({ kind: "packet", params: { capture: "tls13", n: 4 } })).toEqual({
      capture: "tls13",
      n: 4,
    });
    expect(packetOf({ kind: "packet", params: { capture: "tls13", n: "4" } })?.n).toBe(4);
  });

  it("reads nothing from another kind, or from params that don't make one", () => {
    expect(packetOf({ kind: "bytes", params: { capture: "tls13", n: 4 } })).toBeUndefined();
    expect(packetOf({ kind: "packet", params: { n: 4 } })).toBeUndefined();
    expect(packetOf({ kind: "packet", params: { capture: "tls13", n: "four" } })).toBeUndefined();
    expect(packetOf(undefined)).toBeUndefined();
  });

  it("reads a lesson's id and a scan's id from their own kinds only", () => {
    expect(lessonIdOf({ kind: "lesson", params: { id: "tcp", step: 2 } })).toBe("tcp");
    expect(lessonIdOf({ kind: "glossary", params: { id: "tcp" } })).toBeUndefined();
    expect(scanIdOf(scanRef("wifi", "sample-wifi"))).toBe("sample-wifi");
    expect(scanIdOf({ kind: "probe", params: { scan: "x" } })).toBeUndefined();
  });
});
