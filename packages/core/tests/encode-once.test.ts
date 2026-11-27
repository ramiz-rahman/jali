/**
 * A layout change encodes its layout once (#28). The link budget's measure, the writer's limits, its read-back check
 * and the address it writes each built the search again, so one action encoded the layout four times.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import { createJali, memoryLocation, memoryStorage, pane, row } from "@jali/core";
import { urlSync } from "../src/features/url-sync";
import { encode } from "../src/layout/codec/codec";

vi.mock("../src/layout/codec/codec", async (original) => {
  const codec = await original<typeof import("../src/layout/codec/codec")>();
  return { ...codec, encode: vi.fn(codec.encode) };
});

const item = { kind: "item", title: "Item", params: { id: Number }, width: { min: 200 } };

describe("encoding a layout for the address", () => {
  for (const sizes of ["local", "link"] as const)
    it(`one action encodes its layout once (sizes: "${sizes}")`, () => {
      const location = memoryLocation();
      const jali = createJali({
        panes: [item],
        layout: row(pane({ kind: "item", params: { id: 1 } }, { id: "a" })),
        features: [urlSync({ location, sizes })],
        storage: memoryStorage(),
        size: { width: 1200, height: 800 },
        moveFocus: false,
      });
      jali.start();
      vi.mocked(encode).mockClear();
      expect(jali.actions.openBeside("a", { kind: "item", params: { id: 2 } }).ok).toBe(true);
      expect(new URLSearchParams(location.search()).get("l")).toBeTruthy();
      expect(vi.mocked(encode)).toHaveBeenCalledTimes(1);
      jali.destroy();
    });
});
