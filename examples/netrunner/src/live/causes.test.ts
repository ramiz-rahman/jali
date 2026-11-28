/** Failures said once per cause (http.ts `byCause`), so a cut connection isn't repeated for everything that needed it. */
import { describe, expect, it } from "vitest";
import { byCause } from "./http";

const OFFLINE = "The browser could not reach the source. Check connectivity and retry.";

describe("byCause", () => {
  it("names together what failed for the same reason, in the order first seen", () => {
    expect(
      byCause([
        { what: "Download", why: OFFLINE },
        { what: "Upload", why: "The request timed out." },
        { what: "HTTP/3 check", why: OFFLINE },
        { what: "Download", why: OFFLINE },
      ]),
    ).toEqual([
      { why: OFFLINE, what: "Download and HTTP/3 check" },
      { why: "The request timed out.", what: "Upload" },
    ]);
  });

  it("lists three or more as a sentence does", () => {
    const what = byCause(
      ["Mumbai", "Frankfurt", "Virginia"].map((what) => ({ what, why: OFFLINE })),
    );
    expect(what).toEqual([{ why: OFFLINE, what: "Mumbai, Frankfurt, and Virginia" }]);
  });
});
