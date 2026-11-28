/**
 * One lesson at one step. Reading a step moves the lab: the pane selects the step's target (a packet, a scan, a
 * probe), and the tool panes linked to it follow, so the explanation and the evidence stay side by side.
 *
 * The step is a pane param (`step`), so it is in the address and a link opens the lesson on the same step. The page
 * after the last step is the self-check. ←/→ move between pages while the lesson has focus; Jali's own keys all
 * carry ⌘ or Ctrl, so these bare arrows are the content's.
 */
import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from "react";
import { GraduationCap } from "lucide-react";
import { definePane, useCommands, type PaneProps } from "jali-layout/react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { LESSONS, lessonById } from "#src/course/lessons/index.ts";
import { clampStep, isCheck, pagesOf } from "#src/course/pages.ts";
import { progressStore, recordVisit } from "#src/course/progress.ts";
import type { Resolved } from "#src/course/refs.ts";
import type { Lesson as LessonData, Step as StepData } from "#src/course/types.ts";
import { pad2 } from "#src/format.ts";
import { useLab, type Lab } from "../lab";
import { Prose } from "../prose";
import { targetRef } from "../refs";
import { Empty } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";
import { glossary } from "../glossary";
import { Check } from "./check";
import { LabLink } from "./lab-link";
import { LessonNav, pageTitles, StepOutline, StepTrack } from "./pages";
import { TryIt } from "./try-it";
import { PaneBody } from "#src/ui/molecules/pane-body.tsx";

const lessonParams = { id: String, step: Number };

function LessonView({
  params,
  node,
  select,
  openBeside,
  openHere,
  peek,
  paused,
}: PaneProps<typeof lessonParams>) {
  const lab = useLab({ node, select, openBeside });
  const found = lessonById(params.id);
  if (!found) {
    return (
      <PaneBody>
        <Empty
          title={`There is no lesson called “${params.id}”`}
          action={
            <Button
              size="sm"
              onClick={() => openHere(lesson({ id: LESSONS[0]?.id ?? "", step: 0 }))}
            >
              Open the first lesson
            </Button>
          }
        >
          The course has {LESSONS.length} lessons: {LESSONS.map((l) => l.id).join(", ")}.
        </Empty>
      </PaneBody>
    );
  }
  return (
    <Step
      data={found}
      page={clampStep(params.step, pagesOf(found))}
      paused={paused}
      select={select}
      openHere={openHere}
      peek={peek}
      lab={lab}
    />
  );
}

interface StepProps {
  data: LessonData;
  page: number;
  paused: boolean;
  select: PaneProps["select"];
  openHere: PaneProps["openHere"];
  peek: PaneProps["peek"];
  lab: Lab;
}

/** Widgets that move with the arrow keys themselves: in one, ← and → are theirs, not the lesson's. */
const ARROW_WIDGETS =
  "input, textarea, select, [contenteditable], [role=slider], [role=radiogroup], [role=tablist], [role=listbox], [role=menu], [role=grid], [role=tree]";

/** Whether the focused element uses ← and → itself: a field, an arrow-key widget, or a box that scrolls sideways. */
function usesArrows(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return !!target.closest(ARROW_WIDGETS) || target.scrollWidth > target.clientWidth;
}

/** The way an arrow key moves the lesson: ← back, → on, 0 for a key that isn't the lesson's. */
function arrowStep(e: KeyboardEvent): -1 | 0 | 1 {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return 0;
  if (usesArrows(e.target)) return 0;
  return e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
}

/** A step's target as a ref, or why it can't be shown. Steps are static data, so this is worked out once per step. */
const resolvedFor = (step: StepData | undefined): Resolved | undefined =>
  step?.show ? targetRef(step.show) : undefined;

function Step({ data, page, paused, select, openHere, peek, lab }: StepProps) {
  const root = useRef<HTMLDivElement>(null);
  // Two lessons can be open side by side (⌥↵ on the outline): each page title gets its own id.
  const titleId = useId();
  const pages = pagesOf(data);
  const check = isCheck(data, page);
  const step = check ? undefined : data.steps[page];
  const resolved = useMemo(() => resolvedFor(step), [step]);
  // The pages opened, as stored: the same array until another is opened, so the store's snapshot stays stable.
  const read = useStore(progressStore, (p) => p[data.id]?.read ?? NONE);

  // Reading a step is progress, and what the step shows is what the lab should show.
  useEffect(() => {
    if (paused) return;
    recordVisit(data.id, page);
    if (resolved?.ok) select(resolved.ref);
  }, [data.id, page, paused, resolved, select]);

  useEffect(() => {
    root.current?.scrollTo?.({ top: 0 });
  }, [data.id, page]);

  const go = (to: number) => {
    const next = Math.min(Math.max(0, to), pages - 1);
    if (next !== page) openHere(lesson({ id: data.id, step: next }));
  };

  // A word looked up is a glance, not a new pane: it opens in the peek sheet over the lesson, so the reading column
  // keeps its width. A glossary already open beside the lesson shows it instead (Jali's peek does that).
  const showTerm = (id: string) => peek(glossary({ term: id }));

  useCommands([
    {
      id: "next",
      title: "Next step",
      disabled: page >= pages - 1 ? "This is the last page" : false,
      run: () => go(page + 1),
    },
    {
      id: "previous",
      title: "Previous step",
      disabled: page <= 0 ? "This is the first step" : false,
      run: () => go(page - 1),
    },
  ]);

  const onKeyDown = (e: KeyboardEvent) => {
    const by = arrowStep(e);
    if (!by) return; // not ours: let it bubble to Jali
    go(page + by);
    e.preventDefault();
  };

  const index = LESSONS.findIndex((l) => l.id === data.id);
  const titles = pageTitles(data);
  const stateOf = (i: number) => pageState(i, page, read);

  return (
    <div
      className="lesson"
      ref={root}
      onKeyDown={onKeyDown}
      tabIndex={0}
      role="region"
      aria-label={`Lesson: ${data.title}`}
    >
      {/* The lesson in one line, its promise on the first page only, and where you are in it. */}
      <header className="lesson-head">
        <p className="lesson-kicker">
          <span>Lesson {pad2(index + 1)}</span>
          <span className="lesson-minutes">{data.minutes} min</span>
        </p>
        <h2>{data.title}</h2>
        {page === 0 ? <p className="lesson-promise">{data.promise}</p> : null}
        <StepTrack titles={titles} stateOf={stateOf} go={go} />
      </header>

      <div className="lesson-body">
        <StepOutline titles={titles} stateOf={stateOf} go={go} />
        <article className="lesson-page" aria-labelledby={titleId} key={`${data.id}-${page}`}>
          {/* The check's heading says what it is; a step says where it is. */}
          {check ? null : (
            <p className="lesson-count">
              Step <span className="lesson-num">{pad2(page + 1)}</span> of{" "}
              <span className="lesson-num" data-total="">
                {pad2(data.steps.length)}
              </span>
            </p>
          )}
          <h3 id={titleId}>{titles[page]}</h3>
          <PageContent data={data} step={step} resolved={resolved} lab={lab} onTerm={showTerm} />
        </article>
      </div>

      <LessonNav
        page={page}
        titles={titles}
        index={index}
        go={go}
        openLesson={(id) => openHere(lesson({ id, step: 0 }))}
      />
    </div>
  );
}

/** A page is "seen" once opened, and only then: skipping ahead to the self-check leaves the steps between unlit. */
const pageState = (i: number, page: number, read: readonly number[]) =>
  i === page ? "current" : read.includes(i) ? "seen" : "ahead";

/** The page's content: a step's lab link, its prose and its "Try it", or the self-check. */
function PageContent({
  data,
  step,
  resolved,
  lab,
  onTerm,
}: {
  data: LessonData;
  step: StepData | undefined;
  resolved: Resolved | undefined;
  lab: Lab;
  onTerm: (id: string) => void;
}) {
  if (!step) return <Check lesson={data} onTerm={onTerm} />;
  return (
    <>
      {resolved ? <LabLink resolved={resolved} lab={lab} /> : null}
      <Prose body={step.body} onTerm={onTerm} />
      {step.tryIt ? <TryIt tryIt={step.tryIt} lab={lab} onTerm={onTerm} /> : null}
    </>
  );
}

/** No page read yet: one array, so the store's snapshot stays stable. */
const NONE: number[] = [];

export const lesson = definePane("lesson", {
  params: lessonParams,
  title: ({ id }) => lessonById(id)?.title ?? "Lesson",
  icon: GraduationCap,
  width: { min: 340, comfortable: 560, max: 760 },
  height: { min: 260 },
  Component: LessonView,
});
