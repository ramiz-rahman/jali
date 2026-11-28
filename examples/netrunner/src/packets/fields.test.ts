/** A field's value read apart from the note a dissector put after it. */
import { describe, expect, it } from "vitest";
import { valueParts } from "./fields";

describe("valueParts", () => {
  it("sets the dissector's note apart from the value", () => {
    expect(valueParts("1 (raw 108657544)")).toEqual({ main: "1", note: "raw 108657544" });
    expect(valueParts("0x0018 (PSH, ACK)")).toEqual({ main: "0x0018", note: "PSH, ACK" });
  });

  it("matches brackets, so a note may hold its own and only the last bracketed part is the note", () => {
    expect(valueParts("8 (Echo (ping) request)")).toEqual({
      main: "8",
      note: "Echo (ping) request",
    });
    expect(valueParts("QUIC v1 (RFC 9000) (0x00000001)")).toEqual({
      main: "QUIC v1 (RFC 9000)",
      note: "0x00000001",
    });
    expect(valueParts("L (on-link) A (autonomous: use SLAAC)")).toEqual({
      main: "L (on-link) A",
      note: "autonomous: use SLAAC",
    });
  });

  it("leaves a value without a trailing note whole", () => {
    expect(valueParts("2052 × 128 = 262,656 bytes")).toEqual({
      main: "2052 × 128 = 262,656 bytes",
    });
    expect(valueParts("(none)")).toEqual({ main: "(none)" });
    expect(valueParts("f(x) and more")).toEqual({ main: "f(x) and more" });
    expect(valueParts("f(x)")).toEqual({ main: "f(x)" });
  });
});
