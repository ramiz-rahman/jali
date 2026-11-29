/**
 * The course outline: the lessons in order, with how far the person has read. Moving down the list (J/K or the
 * arrows) selects a lesson, and a lesson pane beside it follows, opening on the step the person was last on.
 */
import { useEffect, type KeyboardEvent } from "react";
import { GraduationCap } from "lucide-react";
import { definePane, useJaliState, type PaneProps } from "jali-layout/react";
import { ItemList } from "#src/vendor/cyberspec/components/ui/item-list.tsx";
import { Progress } from "#src/vendor/cyberspec/components/ui/progress.tsx";
import { LESSONS, lessonById } from "#src/course/lessons/index.ts";
import { coursePercent, firstOpen, resume, stepsRead } from "#src/course/pages.ts";
import { progressStore, type Progress as Read } from "#src/course/progress.ts";
import type { Lesson } from "#src/course/types.ts";
import { listMove } from "#src/ui/lib/keys.ts";
import { useStore } from "#src/ui/lib/use-store.ts";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";
import { lesson } from "./lesson";
import { lessonIdOf } from "./refs";

/** The lesson pane for `l`, on the page the person was last on. */
const resumed = (progress: Read, l: Lesson) => lesson({ id: l.id, step: resume(progress, l) });

function Lessons({ node, select, openBeside }: PaneProps) {
  const progress = useStore(progressStore);
  // The cursor is on the lesson Jali has selected: it starts here on what a following lesson shows (`selects`).
  const selected = useJaliState((s) => s.selection[node.id]?.ref);
  const id = lessonIdOf(selected);
  const current = id === undefined ? undefined : lessonById(id);

  // Nothing selected and nothing following to start from: begin where the person left off. Only the first render
  // decides; later progress must not move the cursor, so progress is read here, not depended on.
  useEffect(() => {
    if (current) return;
    const start = firstOpen(progressStore.get());
    if (start) select(resumed(progressStore.get(), start));
  }, [current, select]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && e.altKey && current) {
      openBeside(resumed(progress, current));
      e.preventDefault();
      return;
    }
    const to = listMove(
      e,
      LESSONS.findIndex((l) => l === current),
      LESSONS.length,
    );
    const next = to === null ? undefined : LESSONS[to];
    if (!next) return; // not ours: let it bubble to Jali
    select(resumed(progress, next));
    e.preventDefault();
  };

  return (
    <PaneBody className="lessons">
      <div
        className="lessons-body"
        onKeyDown={onKeyDown}
        title="J and K move through the lessons; ⌥↵ opens one beside"
      >
        <Progress label="Your progress" variant="thin" value={coursePercent(progress)} />
        <ItemList
          label="Lessons"
          activation="automatic"
          value={current?.id ?? null}
          onValueChange={(v) => {
            const next = lessonById(String(v));
            if (next && next !== current) select(resumed(progress, next));
          }}
          items={LESSONS.map((l) => {
            // In steps, as the lesson counts them: "8 steps", then "3 of 8 steps read".
            const read = stepsRead(progress, l);
            const n = l.steps.length;
            const steps =
              read === 0
                ? `${n} steps`
                : read < n
                  ? `${read} of ${n} steps read`
                  : `all ${n} steps read`;
            return { value: l.id, label: l.title, meta: `${l.minutes} min · ${steps}` };
          })}
        />
      </div>
    </PaneBody>
  );
}

export const lessons = definePane("lessons", {
  title: "Course",
  icon: GraduationCap,
  selects: "lesson",
  // Titles wrap (course.css), so the outline gives its room to the lesson and the lab beside it.
  width: { min: 280, comfortable: 340 },
  height: { min: 260 },
  Component: Lessons,
});
