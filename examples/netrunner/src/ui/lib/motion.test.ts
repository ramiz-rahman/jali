/** Decoding in (motion.ts): a value mid-decode keeps its shape and is never a different value. */
import { describe, expect, it } from "vitest";
import { NOISE, decodeFrame } from "./motion";

const VALUES = [
  "192.168.1.1",
  "100.64.0.1",
  "fe80::1c2b:3aff:fe4d:5e6f",
  "0x0800",
  "Ethernet II",
  "80 MHz",
];

describe("decodeFrame", () => {
  it("never draws a letter or a digit the value doesn't have in that place", () => {
    for (const value of VALUES)
      for (let p = 0; p <= 1; p += 0.05)
        for (let i = 0; i < 20; i++) {
          const frame = [...decodeFrame(value, p)];
          [...value].forEach((c, at) => {
            const shown = frame[at] ?? "";
            if (/[\p{L}\p{N}]/u.test(shown)) expect(shown).toBe(c);
          });
        }
  });

  it("holds punctuation and spaces, so the value's shape is there from the start", () => {
    const frame = decodeFrame("192.168.1.1", 0);
    expect(frame.replace(/[^.]/g, "")).toBe("...");
    expect([...frame].length).toBe("192.168.1.1".length);
    expect(decodeFrame("Ethernet II", 0).charAt(8)).toBe(" ");
  });

  it("reads left to right, and is the value once done", () => {
    expect(decodeFrame("192.168.1.1", 0.5, () => 0)).toBe(
      `192.1${NOISE[0]}${NOISE[0]}.${NOISE[0]}.${NOISE[0]}`,
    );
    expect(decodeFrame("192.168.1.1", 1)).toBe("192.168.1.1");
  });

  it("draws its noise from marks no value is written in", () => {
    expect(NOISE).not.toMatch(/[\p{L}\p{N}.:\-/ ]/u);
  });
});
