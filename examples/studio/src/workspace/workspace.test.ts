import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { listCommands, type Jali } from "jali-layout";
import {
  answerDiscard,
  chooserRequest,
  discardQuestion,
  lastAnnouncement,
  paneStateOf,
  reportPaneState,
  reportUnsaved,
  testJaliOptions,
} from "jali-layout/testing";
import { audible, channelOf } from "../model/mix";
import { clip } from "../panes/clip";
import { transcript } from "../panes/transcript";
import { createServices } from "../services";
import { wordsFor } from "../sessions/derive";
import type { SessionId } from "../sessions/ids";
import { loadSessions, sessionById } from "../sessions/load";
import type { SegmentData } from "../sessions/types";
import { slashForSearch, spaceForTransport } from "../shell/keys";
import { kinds, startStudio } from "./createStudioJali";
import { openFollowing } from "@jali-examples/shared/kit/workspace";
import { sessionInLayout } from "../panes/shared/links";
import { sessionOf } from "../panes/shared/refs";

/** The app's workspace as it starts, with nothing shared: a memory address and storage, a fixed size, no DOM focus, no
 *  sound. */
async function testJali({ search = "", width = 1440, height = 808 } = {}) {
  const services = createServices({ persist: false, audio: false });
  const { options, location } = testJaliOptions({ search, size: { width, height } });
  const jali = await startStudio(services, options);
  return { jali, location, services };
}

/** What the chooser was asked (the engine's state: what Jali's chooser dialog renders). */
const chooser = (jali: Jali) => {
  const request = chooserRequest(jali);
  if (!request) throw new Error("the chooser is not asking");
  return request;
};
const run = (jali: Jali, id: string) =>
  listCommands(jali)
    .find((c) => c.id === id)!
    .run();

/** The panes folded for room, in tree order. */
const folded = (jali: Jali) =>
  jali
    .model()
    .panes.filter((p) => p.where === "folded")
    .map((p) => p.id);
const ids = (jali: Jali) => jali.model().panes.map((p) => p.id);
const shown = (jali: Jali, id: string) => jali.model().pane(id)?.ref.params;
// The sessions' data loads on demand in the app; here, all of it first.
await loadSessions();

const APOLLO: SessionId = "apollo11-landing";
const DINNER: SessionId = "dinner-party";

describe("the studio workspace", () => {
  afterEach(() => vi.useRealTimers());

  it("opens on Edit: a library, the panes that follow it, and a segment detail that follows the transcript", async () => {
    const { jali } = await testJali();
    expect(jali.get().presetId).toBe("edit");
    expect(ids(jali)).toEqual(["library", "transcript", "timeline", "clip"]);
    for (const id of ["transcript", "timeline"])
      expect(jali.model().pane(id)).toMatchObject({ linkedTo: "library", follows: true });
    expect(jali.model().pane("clip")).toMatchObject({ linkedTo: "transcript", follows: true });
    expect(sessionInLayout(jali)).toBe(APOLLO);
  });

  it("brings each layout back as it was left, and Reset puts the one in use back to its design", async () => {
    const { jali } = await testJali();
    jali.actions.preset("mix");
    expect(ids(jali)).toContain("markers");
    jali.actions.close("markers");
    expect(ids(jali)).not.toContain("markers");
    jali.actions.preset("edit");
    jali.actions.preset("mix");
    expect(ids(jali), "Mix as it was left").not.toContain("markers");
    run(jali, "layout.reset");
    expect(jali.get().presetId).toBe("mix");
    expect(ids(jali), "Mix as designed").toContain("markers");
    jali.actions.preset("edit");
    jali.actions.preset("mix");
    expect(ids(jali), "the reset arrangement is the one kept").toContain("markers");
  });

  it("has four layouts, each with rows and columns, and nothing folds at 1440 by 900", async () => {
    for (const preset of ["edit", "mix", "review", "compare"]) {
      const { jali } = await testJali();
      jali.actions.preset(preset);
      const kindsOf = jali.model().panes.map((p) => p.ref.kind);
      expect(kindsOf, preset).toContain("library");
      expect(folded(jali), preset).toEqual([]);
    }
  });

  it("gives every kind an honest minimum width, so a narrow window folds instead of squeezing", async () => {
    for (const k of kinds) expect(k.width?.min, k.kind).toBeGreaterThanOrEqual(240);
    const narrow = (await testJali({ width: 900 })).jali;
    expect(folded(narrow).length).toBeGreaterThan(0);
    // Folded panes stay mounted and in the layout: the shelf lists them.
    expect(ids(narrow)).toEqual(["library", "transcript", "timeline", "clip"]);
  });

  it("moves every follower of the library together once its selection rests, each kind its own way", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    jali.actions.preset("mix");
    jali.actions.select("library", transcript({ session: DINNER }));
    expect(shown(jali, "mixer")?.session).toBe(APOLLO);
    vi.advanceTimersByTime(200);
    // The timeline, the mixer and the markers all show the selected session (their kinds' `follow`).
    for (const id of ["timeline", "mixer", "markers"])
      expect(shown(jali, id)?.session).toBe(DINNER);
  });

  it("follows a segment: the transcript selects it, and the detail shows it", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    jali.actions.select("transcript", clip({ session: APOLLO, segment: "s05" }));
    vi.advanceTimersByTime(200);
    expect(shown(jali, "clip")).toEqual({ session: APOLLO, segment: "s05" });
  });

  it("compares: keep the segment detail, open another, and the two sit side by side", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    jali.actions.setKept("clip", true);
    jali.actions.select("transcript", clip({ session: APOLLO, segment: "s08" }));
    const opened = openFollowing(jali, "transcript", clip({ session: APOLLO, segment: "s08" }))!;
    expect(opened).not.toBe("clip");
    expect(jali.model().pane(opened)).toMatchObject({ follows: true, linkedTo: "transcript" });
    expect(jali.model().pane("clip")).toMatchObject({
      kept: true,
      ref: clip({ session: APOLLO, segment: "s01" }),
    });
    // The kept one stays as the cursor moves on; the new one follows.
    jali.actions.select("transcript", clip({ session: APOLLO, segment: "s10" }));
    vi.advanceTimersByTime(200);
    expect(shown(jali, opened)?.segment).toBe("s10");
    expect(shown(jali, "clip")?.segment).toBe("s01");
  });

  it("starts Compare with one segment kept and one following", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    jali.actions.preset("compare");
    expect(jali.model().pane("clip-a")).toMatchObject({ kept: true, linkedTo: "transcript" });
    jali.actions.select("transcript", clip({ session: APOLLO, segment: "s12" }));
    vi.advanceTimersByTime(200);
    expect(shown(jali, "clip")?.segment).toBe("s12");
    expect(shown(jali, "clip-a")?.segment).toBe("s39");
  });

  it("switching from Edit to Compare, the transcript's cursor takes Compare's segment (the layout's word wins)", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    jali.actions.select("transcript", clip({ session: APOLLO, segment: "s05" }));
    vi.advanceTimersByTime(200);
    jali.actions.preset("compare");
    expect(shown(jali, "clip-a")).toEqual({ session: APOLLO, segment: "s39" });
    expect(shown(jali, "clip")).toEqual({ session: APOLLO, segment: "s47" });
    expect(jali.get().selection.transcript?.ref).toEqual(clip({ session: APOLLO, segment: "s47" }));
  });

  it("keeps the layout in the address: a link opens the same arrangement and session", async () => {
    vi.useFakeTimers();
    const { jali, location } = await testJali();
    jali.actions.preset("review");
    jali.actions.select("library", transcript({ session: DINNER }));
    // The follow, then the address: a replace is written at most every 250 ms.
    vi.advanceTimersByTime(250);
    const link = location.search();
    expect(new URLSearchParams(link).get("l")).toBeTruthy();
    expect(new URLSearchParams(link).get("preset")).toBe("review");

    const { jali: reader } = await testJali({ search: link });
    expect(ids(reader)).toEqual(ids(jali));
    expect(reader.get().presetId).toBe("review");
    expect(sessionInLayout(reader)).toBe(DINNER);
    expect(shown(reader, "timeline")?.session).toBe(DINNER);
  });

  it("starts on the session the layout shows: the transport loads it, and the library works on it", async () => {
    vi.useFakeTimers();
    const { jali, location } = await testJali();
    jali.actions.select("library", transcript({ session: DINNER }));
    vi.advanceTimersByTime(250);
    const { jali: reader, services } = await testJali({ search: location.search() });
    expect(services.engine.get().session).toBe(DINNER);
    expect(reader.get().selection.library?.ref).toEqual(transcript({ session: DINNER }));
    // A plain start: the first session, in the transport and the library both.
    const { jali: plain, services: first } = await testJali();
    expect(first.engine.get().session).toBe(APOLLO);
    expect(plain.get().selection.library?.ref).toEqual(transcript({ session: APOLLO }));
  });

  it("asks before a layout without the transcript loses its unsaved corrections", async () => {
    const { jali } = await testJali();
    // What the transcript's `useUnsaved` reports, and the Discard button: the engine's steps, as React calls them.
    reportUnsaved(jali, "transcript", "2 unsaved corrections");
    expect(jali.actions.preset("mix")).toMatchObject({ ok: false, reason: "unsaved" });
    expect(discardQuestion(jali)?.panes).toEqual(["transcript"]);
    expect(jali.get().presetId).toBe("edit");
    answerDiscard(jali, "discard");
    expect(jali.get().presetId).toBe("mix");
  });

  it("moves to a layout that has the transcript without asking: the pane and its draft come along", async () => {
    const { jali } = await testJali();
    reportUnsaved(jali, "transcript", "1 unsaved correction");
    expect(jali.actions.preset("review")).toMatchObject({ ok: true });
    expect(jali.get().unsaved.transcript).toBeTruthy();
  });

  it("holds only the transcript while it has unsaved corrections: the other followers move on", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    // What the transcript's `useUnsaved` reports while its draft has corrections (panes/transcript/useCorrections.ts).
    reportUnsaved(jali, "transcript", "1 unsaved correction");
    jali.actions.select("library", transcript({ session: DINNER }));
    vi.advanceTimersByTime(200);
    expect(shown(jali, "transcript")?.session).toBe(APOLLO);
    expect(shown(jali, "timeline")?.session).toBe(DINNER);
    // It still follows, nothing is kept for it, and the workspace says why it stayed.
    expect(jali.model().pane("transcript")).toMatchObject({ follows: true });
    expect(jali.model().pane("transcript")?.kept).toBeFalsy();
    expect(lastAnnouncement(jali)).toMatch(/stays put/);
    // Saved (or discarded): it catches up with the library at once.
    reportUnsaved(jali, "transcript", null);
    expect(shown(jali, "transcript")?.session).toBe(DINNER);
  });

  it("leaves a session's draft behind when the transcript moves on to another session", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    const draft = () => paneStateOf(jali, "transcript")?.draft;
    // A correction in the landing's first line, the way the transcript keeps it (panes/transcript/useCorrections.ts).
    reportPaneState(jali, "transcript", "draft", { s01: "Houston, Tranquility Base." });
    reportUnsaved(jali, "transcript", "1 unsaved correction");
    jali.actions.select("library", transcript({ session: DINNER }));
    vi.advanceTimersByTime(200);
    expect(draft()).toEqual({ s01: "Houston, Tranquility Base." });
    // Discarded: the transcript catches up with the dinner, and the dinner's s01 is not given the landing's words.
    reportUnsaved(jali, "transcript", null);
    expect(shown(jali, "transcript")?.session).toBe(DINNER);
    expect(draft()).toBeUndefined();
  });

  it("lists the app's commands in ⌘K, with their keys", async () => {
    const { jali } = await testJali();
    const listed = listCommands(jali);
    expect(listed.find((c) => c.id === "studio.play")?.keys).toBe("⌘K ⌘P");
    expect(listed.find((c) => c.id === "studio.segment")?.keys).toBe("⌘K ⌘S");
    expect(listed.some((c) => c.title === "Jump to marker…")).toBe(true);
    expect(listed.some((c) => c.title === "Layout: Mix")).toBe(true);
  });

  // Jali gains default keys: one that Studio already bound is dropped with a warning (J013), and people lose it.
  it("binds no key Jali's own commands have", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { jali } = await testJali();
    listCommands(jali);
    expect(warn.mock.calls.flat().filter((m) => String(m).includes("J013"))).toEqual([]);
    warn.mockRestore();
  });

  it("asks for a segment in Jali's chooser, then goes there and selects it in the transcript", async () => {
    const { jali, services } = await testJali();
    run(jali, "studio.segment");
    const request = chooser(jali);
    expect(request.title).toBe("Go to segment…");
    // The person types a word from the line: it is in the label.
    const orange = request.items.find((s) => request.label(s).includes("orange"));
    expect(orange).toBeUndefined(); // the landing has no oranges
    const storm = request.items.find((s) =>
      request.label(s).startsWith("THE EAGLE HAS LANDED"),
    ) as SegmentData;
    expect(request.hint!(storm)).toContain("Neil A. Armstrong");
    request.onChoose(storm);
    expect(services.engine.position()).toBeCloseTo(storm.start);
    expect(jali.get().selection.transcript?.ref).toEqual(
      clip({ session: APOLLO, segment: storm.id }),
    );
  });

  it("jumps to a marker, the person's own included", async () => {
    const { jali, services } = await testJali();
    services.edits.editorFor(sessionById(APOLLO)!).addMarker(42.5, "Good quote");
    run(jali, "studio.marker");
    const request = chooser(jali);
    const mine = request.items.find((m) => request.label(m) === "Good quote")!;
    expect(request.hint!(mine)).toBe("00:42");
    request.onChoose(mine);
    expect(services.engine.position()).toBeCloseTo(42.5);
  });

  it("adds a marker at the playhead, named by its time", async () => {
    const { jali, services } = await testJali();
    services.engine.seek(61.3);
    run(jali, "studio.add-marker");
    expect(services.edits.of(APOLLO).markers?.some((m) => m.label === "Marker at 01:01")).toBe(
      true,
    );
  });

  it("leaves Space to the app: Jali binds no single key, and Space is reserved", async () => {
    const { jali } = await testJali();
    const single = jali.keymap.entries.flatMap(([, seqs]) =>
      seqs.filter((s) => s.length === 1 && s[0]!.key === " "),
    );
    expect(single).toEqual([]);
  });

  it("plays and pauses with Space everywhere but where Space types or presses something", () => {
    const key = (target: Element, init: KeyboardEventInit = {}) => {
      let event!: KeyboardEvent;
      target.addEventListener("keydown", (e) => (event = e as KeyboardEvent), { once: true });
      target.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, ...init }));
      return event;
    };
    const el = (html: string) => {
      const box = document.createElement("div");
      box.innerHTML = html;
      document.body.append(box);
      return box.firstElementChild!;
    };
    expect(spaceForTransport(key(document.body))).toBe(true);
    expect(spaceForTransport(key(el('<div role="listbox" tabindex="0"></div>')))).toBe(true);
    expect(spaceForTransport(key(el('<input type="range">')))).toBe(true);
    expect(spaceForTransport(key(el("<textarea></textarea>")))).toBe(false);
    expect(spaceForTransport(key(el("<input>")))).toBe(false);
    expect(spaceForTransport(key(el("<button>Mute</button>")))).toBe(false);
    expect(spaceForTransport(key(el('<div role="tab" tabindex="0"></div>')))).toBe(false);
    expect(
      spaceForTransport(
        key(el('<div role="dialog"><span tabindex="0"></span></div>').firstElementChild!),
      ),
    ).toBe(false);
    // Shift+Space is the lists' peek; a pane that claimed the key keeps it.
    expect(spaceForTransport(key(document.body, { shiftKey: true }))).toBe(false);
    const claimed = key(document.body, { cancelable: true });
    claimed.preventDefault();
    expect(spaceForTransport(claimed)).toBe(false);
    expect(slashForSearch(new KeyboardEvent("keydown", { key: "/" }))).toBe(true);
  });
});

describe("the transport", () => {
  afterEach(() => vi.useRealTimers());

  it("is a silent clock without Web Audio: play, seek, loop and stop at the end", () => {
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "setTimeout", "performance", "Date"],
    });
    const { engine } = createServices({ persist: false, audio: false });
    engine.load(APOLLO);
    expect(engine.get().status).toBe("ready");
    engine.play(10);
    vi.advanceTimersByTime(2000);
    expect(engine.position()).toBeCloseTo(12, 0);
    engine.setRate(1.5);
    vi.advanceTimersByTime(2000);
    expect(engine.position()).toBeCloseTo(15, 0);
    // A loop of one segment: the playhead wraps at its end.
    const seg = sessionById(APOLLO)!.segments[3]!;
    engine.setLoop({ start: seg.start, end: seg.end, segment: seg.id });
    vi.advanceTimersByTime(((seg.end - seg.start) / 1.5) * 1000 + 300);
    expect(engine.position()).toBeGreaterThanOrEqual(seg.start);
    expect(engine.position()).toBeLessThan(seg.end);
    engine.setLoop(null);
    engine.seek(sessionById(APOLLO)!.duration - 0.5);
    vi.advanceTimersByTime(2000);
    expect(engine.get().playing).toBe(false);
  });

  it("switches sessions paused, at the start", () => {
    const { engine } = createServices({ persist: false, audio: false });
    engine.play(20);
    engine.load(DINNER);
    expect(engine.get()).toMatchObject({ session: DINNER, playing: false, at: 0 });
  });
});

// How the session being worked on keeps the transport and the library together (panes/shared/links.ts's workOn,
// followTransport.ts), as it is: what a change to that rule must keep, or say it changes.
describe("the session being worked on", () => {
  afterEach(() => vi.useRealTimers());
  const library = (jali: Jali) => sessionOf(jali.get().selection.library?.ref);

  it("is the one ⌘K's Open session… chose: the transport loads it, and the library selects it at once", async () => {
    vi.useFakeTimers();
    const { jali, services } = await testJali();
    run(jali, "studio.session");
    chooser(jali).onChoose(DINNER);
    expect(services.engine.get().session).toBe(DINNER);
    expect(library(jali)).toBe(DINNER);
    vi.advanceTimersByTime(200);
    expect(shown(jali, "timeline")?.session).toBe(DINNER);
  });

  it("is the one a layout opens on: its followers come to it, and a kept segment detail takes its first segment", async () => {
    vi.useFakeTimers();
    const { jali, services } = await testJali();
    run(jali, "studio.session");
    chooser(jali).onChoose(DINNER);
    vi.advanceTimersByTime(200);
    // Compare was designed on the landing, with one segment kept (s39).
    jali.actions.preset("compare");
    expect(library(jali)).toBe(DINNER);
    vi.advanceTimersByTime(200);
    for (const id of ["transcript", "timeline"]) expect(shown(jali, id)?.session).toBe(DINNER);
    const first = sessionById(DINNER)!.segments[0]!.id;
    expect(shown(jali, "clip-a")).toEqual({ session: DINNER, segment: first });
    expect(services.engine.get().session).toBe(DINNER);
  });

  it("stays where it is when the transport is given another session from a pane (a kept pane's load key)", async () => {
    vi.useFakeTimers();
    const { jali, services } = await testJali();
    services.engine.cue(DINNER, 0);
    expect(services.engine.get().session).toBe(DINNER);
    vi.advanceTimersByTime(200);
    expect(library(jali)).toBe(APOLLO);
    expect(shown(jali, "timeline")?.session).toBe(APOLLO);
  });

  it("is not re-chosen by a layout change that keeps the layout (Reset, a closed pane)", async () => {
    vi.useFakeTimers();
    const { jali, services } = await testJali();
    services.engine.cue(DINNER, 0);
    jali.actions.close("timeline");
    vi.advanceTimersByTime(200);
    expect(library(jali)).toBe(APOLLO);
  });
});

describe("sessions of three, eight and four tracks", () => {
  afterEach(() => vi.useRealTimers());
  const SONG: SessionId = "light-caught-by-the-stone";

  it("starts each session's mix from the catalogue, and solo counts only that session's tracks", async () => {
    const { services } = await testJali();
    const { edits } = services;
    expect(channelOf(APOLLO, edits.of(APOLLO).mix, "pao").gain).toBe(-12);
    expect(channelOf(DINNER, edits.of(DINNER).mix, "p05").pan).toBeLessThan(0);
    expect(channelOf(DINNER, edits.of(DINNER).mix, "p08").pan).toBeGreaterThan(0);
    const song = sessionById(SONG)!;
    edits.editorFor(sessionById(SONG)!).setChannel("bass", { solo: true });
    expect(audible(SONG, edits.of(SONG).mix, "bass", song.tracks)).toBe(true);
    expect(audible(SONG, edits.of(SONG).mix, "drums", song.tracks)).toBe(false);
    // A solo in the song mutes nothing in the landing.
    expect(audible(APOLLO, edits.of(APOLLO).mix, "air-ground", sessionById(APOLLO)!.tracks)).toBe(
      true,
    );
  });

  it("moves every layout between the sessions: every follower of the library goes along", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    for (const preset of ["edit", "mix", "review", "compare"]) {
      jali.actions.preset(preset);
      for (const id of [SONG, DINNER, APOLLO]) {
        jali.actions.select("library", transcript({ session: id }));
        vi.advanceTimersByTime(200);
        for (const p of jali.model().panes)
          if (p.linkedTo === "library" && p.follows)
            expect(p.ref.params.session, `${preset} ${p.id}`).toBe(id);
      }
      expect(folded(jali), preset).toEqual([]);
    }
  });

  it("names the song's detail a line and its transcript Lyrics", async () => {
    vi.useFakeTimers();
    const { jali } = await testJali();
    expect(jali.model().pane("transcript")?.title).toMatch(/^Transcript · /);
    jali.actions.select("library", transcript({ session: SONG }));
    vi.advanceTimersByTime(200);
    jali.actions.select("transcript", clip({ session: SONG, segment: "s03" }));
    vi.advanceTimersByTime(200);
    expect(jali.model().pane("transcript")?.title).toMatch(/^Lyrics · /);
    expect(jali.model().pane("clip")?.title).toBe("Line 3");
  });
});

describe("corrections", () => {
  it("re-times a corrected line across the clip's voiced part", () => {
    const seg = sessionById(APOLLO)!.segments[1]!;
    expect(wordsFor(seg, seg.text)).toBe(seg.words);
    const words = wordsFor(seg, "Thanks for having me here.");
    expect(words.map((w) => w[0])).toEqual(["Thanks", "for", "having", "me", "here."]);
    expect(words[0]![1]).toBeCloseTo(seg.voiced[0]);
    expect(words.at(-1)![2]).toBeCloseTo(seg.voiced[1]);
  });

  it("saves corrections in the app's store, and drops one put back as recorded", () => {
    const { edits } = createServices({ persist: false, audio: false });
    const seg = sessionById(APOLLO)!.segments[0]!;
    edits
      .editorFor(sessionById(APOLLO)!)
      .saveCorrections({ [seg.id]: "Eagle, you are looking great." });
    expect(edits.of(APOLLO).corrections[seg.id]).toBe("Eagle, you are looking great.");
    edits.editorFor(sessionById(APOLLO)!).saveCorrections({ [seg.id]: seg.text });
    expect(edits.of(APOLLO).corrections[seg.id]).toBeUndefined();
  });
});
