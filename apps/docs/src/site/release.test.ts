import { describe, expect, it } from "vite-plus/test";
import { version } from "../../../../tooling/released-api.json";
import { releaseGuide } from "./release";

describe("links to the published manual", () => {
  it("opens the matching guide for a published page", () => {
    expect(releaseGuide("/get-started/quickstart").href).toContain(
      `/blob/v${version}/packages/jali/docs/get-started/quickstart.md`,
    );
  });

  it("sends the home page and new guides to the published index", () => {
    for (const path of ["/", "/reference/future-api"]) {
      expect(releaseGuide(path)).toEqual({
        href: expect.stringContaining(`/blob/v${version}/packages/jali/docs/README.md`),
        title: `${version} docs index`,
      });
    }
  });
});
