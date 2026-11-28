import { describe, expect, it } from "vite-plus/test";
import type { ObjectRef } from "jali-layout";
import { libraryRef, segmentOf, sessionOf } from "./refs";

const clipRef = (session: string, segment: string | number): ObjectRef => ({
  kind: "clip",
  params: { session, segment },
});

describe("what a ref names", () => {
  it("reads a session only when the library has it", () => {
    expect(sessionOf({ kind: "mixer", params: { session: "dinner-party" } })).toBe("dinner-party");
    expect(sessionOf({ kind: "mixer", params: { session: "from-another-copy" } })).toBeUndefined();
    expect(sessionOf(libraryRef())).toBeUndefined();
    expect(sessionOf(undefined)).toBeUndefined();
  });

  it("reads a segment detail's segment, in one session or in any", () => {
    const ref = clipRef("apollo11-landing", "s05");
    expect(segmentOf(ref)).toBe("s05");
    expect(segmentOf(ref, "apollo11-landing")).toBe("s05");
    expect(segmentOf(ref, "dinner-party")).toBeUndefined();
    // Another kind's ref, a session the library doesn't have, or a segment that isn't a name: none.
    expect(
      segmentOf({ kind: "transcript", params: { session: "apollo11-landing" } }),
    ).toBeUndefined();
    expect(segmentOf(clipRef("from-another-copy", "s05"))).toBeUndefined();
    expect(segmentOf(clipRef("apollo11-landing", 5))).toBeUndefined();
  });
});
