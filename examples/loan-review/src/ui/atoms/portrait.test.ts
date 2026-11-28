import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { PHOTOS, portraitSlug } from "./portrait";

const dir = join(import.meta.dirname, "../../../public/media/applicants");

describe("applicant photos", () => {
  it("lists exactly the files on disk, so none is asked for that isn't there", () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".webp"))
      .map((f) => f.slice(0, -".webp".length))
      .sort();
    expect([...PHOTOS].sort()).toEqual(files);
  });

  it("names a photo after the borrower, as a file name", () => {
    expect(portraitSlug("Emily Carter")).toBe("emily-carter");
    expect(portraitSlug("Kevin O'Brien")).toBe("kevin-obrien");
  });
});
