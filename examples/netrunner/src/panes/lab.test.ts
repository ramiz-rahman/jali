/**
 * Where a source's selection is shown (`planFor`): on screen already, a follower brought to the front, the lab's
 * place, or beside the source; and, for the packet list's quiet pick, only when nothing following it is on screen.
 * On the layouts of a test workspace, and on followers made up where a layout can't put them.
 */
import { describe, expect, it } from "vite-plus/test";
import type { ObjectRef, PaneOf } from "jali-layout";
import { testJaliOptions } from "jali-layout/testing";
import { createNetrunnerJali } from "#src/workspace/create-netrunner-jali.ts";
import { kindRules } from "./kind-rules";
import { planFor } from "./lab";

function layout(preset: string, source: string, { width = 1440, height = 900 } = {}) {
  const { options } = testJaliOptions({ size: { width, height } });
  const jali = createNetrunnerJali(options);
  jali.actions.preset(preset);
  const followers = jali.model().panes.filter((p) => p.linkedTo === source && p.follows);
  return { jali, rules: kindRules(jali), followers };
}
const course = (size?: { width: number; height: number }) => layout("course", "lesson", size);

const packetRef = (n: number): ObjectRef => ({
  kind: "packet",
  params: { capture: "tcp-lifecycle", n },
});
const wifiRef: ObjectRef = { kind: "wifi", params: { scan: "sample-wifi" } };
const ladderRef: ObjectRef = { kind: "ladder", params: { capture: "tcp-lifecycle" } };

describe("where the lab shows a source's selection", () => {
  it("shows a packet in the lab's place, which is on screen", () => {
    const { rules, followers } = course();
    expect(planFor(rules, followers, packetRef(3))).toEqual({ to: "shown" });
  });

  it("brings forward a follower a tab away that shows it", () => {
    const { jali, rules, followers } = course();
    expect(jali.model().pane("ladder")?.where).toBe("tab");
    expect(planFor(rules, followers, ladderRef)).toEqual({ to: "front", pane: "ladder" });
  });

  it("gives the place a packet even where a tab could show it, and brings the place forward when it is away", () => {
    const { jali, rules, followers } = course({ width: 390, height: 844 });
    expect(jali.model().pane("packet")?.where).not.toBe("shown");
    expect(planFor(rules, followers, packetRef(3))).toEqual({ to: "front", pane: "packet" });
  });

  it("puts what no follower shows in the lab's place", () => {
    const { rules, followers } = course();
    expect(planFor(rules, followers, wifiRef)).toEqual({
      to: "place",
      pane: "packet",
      ref: wifiRef,
    });
  });

  it("opens it beside the source when the source has no place", () => {
    const { rules, followers } = course();
    const placeless = followers.filter((f) => f.id !== "packet");
    expect(planFor(rules, placeless, wifiRef)).toEqual({ to: "beside" });
  });
});

describe("the packet list's quiet pick", () => {
  it("leaves the layout as it is while a pane following the list is on screen", () => {
    const { rules, followers } = layout("lab", "packets");
    expect(followers.some((f) => f.where === "shown")).toBe(true);
    expect(planFor(rules, followers, packetRef(3), "quiet")).toEqual({ to: "stay" });
  });

  it("goes on to the dissection on a phone, where the list is the one pane shown", () => {
    const { rules, followers } = layout("lab", "packets", { width: 390, height: 844 });
    expect(followers.some((f) => f.where === "shown")).toBe(false);
    expect(planFor(rules, followers, packetRef(3), "quiet")).toEqual({
      to: "front",
      pane: "packet",
    });
  });

  // Made up: a list maximised over its followers hides them all.
  const follower = (id: string, kind: string, where: PaneOf["where"]) =>
    ({ id, ref: { kind, params: {} }, where }) as unknown as PaneOf;
  const { rules } = layout("lab", "packets");

  it("leaves a maximised list as it is", () => {
    const hidden = [follower("ladder", "ladder", "hidden"), follower("packet", "packet", "hidden")];
    expect(planFor(rules, hidden, packetRef(3), "quiet")).toEqual({ to: "stay" });
  });

  it("brings forward the follower of the pick's own kind, not the first that could show it", () => {
    const away = [follower("ladder", "ladder", "tab"), follower("dx", "packet", "folded")];
    expect(planFor(rules, away, packetRef(3), "quiet")).toEqual({ to: "front", pane: "dx" });
    expect(planFor(rules, away, packetRef(3))).toEqual({ to: "front", pane: "ladder" });
  });
});
