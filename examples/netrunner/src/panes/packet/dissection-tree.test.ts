/** A field's bytes in words, as the dissection says them. */
import { describe, expect, it } from "vitest";
import { byteSpan } from "./dissection-tree";

describe("byteSpan", () => {
  it("counts bytes as a person does", () => {
    expect(byteSpan({ offset: 34, length: 32 })).toBe("bytes 34–65");
    expect(byteSpan({ offset: 47, length: 1 })).toBe("byte 47");
    expect(byteSpan({ offset: 0, length: 0 })).toBe("no bytes of its own");
  });
});
