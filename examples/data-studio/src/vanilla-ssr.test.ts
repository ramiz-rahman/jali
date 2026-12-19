// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { defineWorkspaceElement } from "jali-layout/vanilla";

describe("jali-layout/vanilla in SSR (Node without DOM)", () => {
  it("imports cleanly and treats defineWorkspaceElement as a safe no-op", () => {
    expect(typeof HTMLElement).toBe("undefined");
    expect(typeof customElements).toBe("undefined");
    expect(defineWorkspaceElement()).toBeUndefined();
    expect(defineWorkspaceElement("custom-workspace")).toBeUndefined();
  });
});
