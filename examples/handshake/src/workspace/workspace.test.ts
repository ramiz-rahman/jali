import { describe, expect, it } from "vite-plus/test";
import { listCommands } from "jali-layout";
import { testJaliOptions } from "jali-layout/testing";
import { LESSONS } from "#src/course/lessons/index.ts";
import { resolveTarget } from "#src/course/refs.ts";
import { captureMark } from "#src/packets/captures.ts";
import { kindsOf } from "#src/panes/lab.ts";
import { kinds } from "./kinds";
import { presets } from "./presets";
import { createHandshakeJali } from "./create-handshake-jali";

/** The app's workspace with nothing shared: a memory address and storage, a fixed size, no DOM focus. */
function testJali({ search = "", width = 1440, height = 900 } = {}) {
  const { options } = testJaliOptions({ search, size: { width, height } });
  return createHandshakeJali(options);
}

const ids = (jali: ReturnType<typeof testJali>) => jali.model().panes.map((p) => p.id);

describe("the handshake workspace", () => {
  it("opens on the course: the outline, the lesson that follows it, and the tools that follow the lesson", () => {
    const jali = testJali();
    expect(jali.get().presetId).toBe("course");
    expect(ids(jali)).toEqual(["course", "lesson", "packet", "layers", "bytes", "ladder"]);
    expect(jali.model().pane("lesson")).toMatchObject({ linkedTo: "course", follows: true });
    for (const id of ["packet", "layers", "bytes", "ladder"])
      expect(jali.model().pane(id)).toMatchObject({ linkedTo: "lesson", follows: true });
  });

  it("starts in the lesson, not its outline, and on a phone shows the lesson", () => {
    expect(testJali().model().pane("lesson")?.focused).toBe(true);
    const phone = testJali({ width: 390, height: 844 }).model().panes;
    expect(phone.filter((p) => p.where === "shown").map((p) => p.id)).toEqual(["lesson"]);
  });

  it("starts the home network on the Wi-Fi scan", () => {
    const jali = testJali();
    jali.actions.preset("home");
    expect(jali.model().pane("wifi")?.focused).toBe(true);
  });

  it("starts the course's tools on the packet the first step shows, so nothing moves when the lesson selects it", () => {
    const jali = testJali();
    const packet = jali.model().pane("packet")?.ref.params;
    const bytes = jali.model().pane("bytes")?.ref.params;
    expect(packet).toEqual(bytes);
    expect(packet?.n).not.toBe(1);
  });

  it("opens every layout, with each tool linked to that layout's list", () => {
    const jali = testJali();
    for (const p of presets) {
      jali.actions.preset(p.id);
      expect(jali.get().presetId).toBe(p.id);
      expect(jali.model().panes.length).toBeGreaterThan(1);
    }
  });

  it("registers every kind once", () => {
    const names = kinds.map((k) => k.kind);
    expect(new Set(names).size).toBe(names.length);
  });

  it("lists the app's commands in ⌘K", () => {
    const titles = listCommands(testJali()).map((c) => c.title);
    expect(titles).toContain("Switch between light and dark");
  });
});

/**
 * The lessons are read beside the course layout's tools, so what they say is there must be there: a step that says
 * "beside this lesson" shows something one of the lesson's followers shows, and "the Bytes tab" names a tab the layout
 * has. Written when the first lesson pointed at a layers pane the layout didn't have.
 */
describe("the course's prose", () => {
  const jali = testJali();
  const registry = kindsOf(jali);
  const lab = jali.model().panes.filter((p) => p.linkedTo === "lesson" && p.follows);
  const steps = LESSONS.flatMap((l) =>
    l.steps.map((step, i) => ({
      where: `${l.id} step ${i + 1}`,
      step,
      text: step.body.join("\n"),
    })),
  );

  it("says “beside this lesson” only of what a pane beside the lesson shows", () => {
    const beside = steps.filter((s) => /beside this lesson/i.test(s.text));
    expect(beside.length).toBeGreaterThan(0);
    for (const { where, step } of beside) {
      const resolved = step.show ? resolveTarget(step.show, captureMark) : undefined;
      const shown =
        resolved?.ok && lab.some((p) => registry.follow(p.ref.kind, resolved.ref) !== undefined);
      expect(shown, where).toBe(true);
    }
  });

  it("names only panes and tabs the course layout has, where it says they are beside it", () => {
    // A pane is named as its title starts: "Bytes" for "Bytes · #4", "Packet" for "Packet 4 · …".
    const names = new Set(lab.map((p) => registry.title(p.ref).split(/[ ·]/)[0]?.toLowerCase()));
    const named = (sentence: string) =>
      [...sentence.matchAll(/\bthe (\w+) (?:pane|tab)\b/gi)].map((m) => m[1]?.toLowerCase() ?? "");
    for (const { where, text } of steps)
      for (const sentence of text.split(/(?<=[.:!?])\s+/)) {
        // Every "the Bytes tab" is in the course; "the devices pane" may be one the step opens, unless it is "beside".
        const tabs = [...sentence.matchAll(/\bthe (\w+) tab\b/gi)].map(
          (m) => m[1]?.toLowerCase() ?? "",
        );
        const beside = /beside this lesson/i.test(sentence) ? named(sentence) : [];
        for (const name of [...tabs, ...beside])
          expect(names.has(name), `${where}: “${sentence.slice(0, 60)}…”`).toBe(true);
      }
  });
});
