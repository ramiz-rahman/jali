/**
 * Where a source's selection is shown (`planFor`), on the course layout of a test workspace: on screen already, a
 * follower brought to the front, the lab's place, or beside the source.
 */
import { describe, expect, it } from "vite-plus/test";
import type { ObjectRef } from "jali-layout";
import { testJaliOptions } from "jali-layout/testing";
import { createNetrunnerJali } from "#src/workspace/create-netrunner-jali.ts";
import { planFor } from "./lab";

function course({ width = 1440, height = 900 } = {}) {
  const { options } = testJaliOptions({ size: { width, height } });
  const jali = createNetrunnerJali(options);
  const followers = jali.model().panes.filter((p) => p.linkedTo === "lesson" && p.follows);
  return { jali, followers };
}

const packetRef = (n: number): ObjectRef => ({
  kind: "packet",
  params: { capture: "tcp-lifecycle", n },
});
const wifiRef: ObjectRef = { kind: "wifi", params: { scan: "sample-wifi" } };
const ladderRef: ObjectRef = { kind: "ladder", params: { capture: "tcp-lifecycle" } };

describe("where the lab shows a source's selection", () => {
  it("shows a packet in the lab's place, which is on screen", () => {
    const { jali, followers } = course();
    expect(planFor(jali, followers, packetRef(3))).toEqual({ to: "shown" });
  });

  it("brings forward a follower a tab away that shows it", () => {
    const { jali, followers } = course();
    expect(jali.model().pane("ladder")?.where).toBe("tab");
    expect(planFor(jali, followers, ladderRef)).toEqual({ to: "front", pane: "ladder" });
  });

  it("gives the place a packet even where a tab could show it, and brings the place forward when it is away", () => {
    const { jali, followers } = course({ width: 390, height: 844 });
    expect(jali.model().pane("packet")?.where).not.toBe("shown");
    expect(planFor(jali, followers, packetRef(3))).toEqual({ to: "front", pane: "packet" });
  });

  it("puts what no follower shows in the lab's place", () => {
    const { jali, followers } = course();
    expect(planFor(jali, followers, wifiRef)).toEqual({
      to: "place",
      pane: "packet",
      ref: wifiRef,
    });
  });

  it("opens it beside the source when the source has no place", () => {
    const { jali, followers } = course();
    const placeless = followers.filter((f) => f.id !== "packet");
    expect(planFor(jali, placeless, wifiRef)).toEqual({ to: "beside" });
  });
});
