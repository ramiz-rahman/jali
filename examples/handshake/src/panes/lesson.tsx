/**
 * One lesson at one step. Reading a step moves the lab: the pane selects the step's target (a packet, a scan, a
 * probe), and the tool panes linked to it follow, so the explanation and the evidence stay side by side.
 *
 * The step is a pane param (`step`), so it is in the address and a link opens the lesson on the same step. The page
 * after the last step is the self-check. ←/→ move between pages while the lesson has focus; Jali's own keys all
 * carry ⌘ or Ctrl, so these bare arrows are the content's.
 */
import { useEffect, useId, useMemo, useRef, type KeyboardEvent } from "react";
import { Crosshair, GraduationCap, ListChecks } from "lucide-react";
import type { Jali, ObjectRef } from "jali-layout";
import { definePane, useCommands, useJali, type PaneProps } from "jali-layout/react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Badge } from "#src/vendor/cyberspec/components/ui/badge.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Collapsible } from "#src/vendor/cyberspec/components/ui/collapsible.tsx";
import { Reticle } from "#src/vendor/cyberspec/components/ui/reticle.tsx";
import { Tooltip } from "#src/vendor/cyberspec/components/ui/tooltip.tsx";
import { LESSONS, lessonById } from "#src/course/lessons/index.ts";
import { clampStep, isCheck, pagesOf } from "#src/course/pages.ts";
import { progressStore, recordVisit } from "#src/course/progress.ts";
import { resolveTarget, type Resolved } from "#src/course/refs.ts";
import type { Lesson as LessonData, Step as StepData } from "#src/course/types.ts";
import { captureMark, captureTitle } from "#src/packets/captures.ts";
import { guessOs, OS_LABEL, type Os } from "#src/scans/commands.ts";
import { CommandLine } from "./scans/recipe";
import { kindsOf, useLab, type Lab } from "./lab";
import { packetOf } from "./refs";
import { Prose } from "./prose";
import { Empty } from "#src/ui/molecules/states.tsx";
import { useStore } from "#src/ui/lib/use-store.ts";
import { glossary } from "./glossary";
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

/** A step's target as a ref, or why it can't be shown. Steps are static data, so this is worked out once per step. */
const resolvedFor = (step: StepData | undefined): Resolved | undefined =>
  step?.show ? resolveTarget(step.show, captureMark) : undefined;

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
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (usesArrows(e.target)) return;
    if (e.key === "ArrowRight") go(page + 1);
    else if (e.key === "ArrowLeft") go(page - 1);
    else return; // not ours: let it bubble to Jali
    e.preventDefault();
  };

  const index = LESSONS.findIndex((l) => l.id === data.id);
  const following = LESSONS[index + 1];
  const titles = pageTitles(data);
  // A page is "seen" once opened, and only then: skipping ahead to the self-check leaves the steps between unlit.
  const stateOf = (i: number) => (i === page ? "current" : read.includes(i) ? "seen" : "ahead");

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
          <span>Lesson {pad(index + 1)}</span>
          <span className="lesson-minutes">{data.minutes} min</span>
        </p>
        <h2>{data.title}</h2>
        {page === 0 ? <p className="lesson-promise">{data.promise}</p> : null}
        <StepTrack titles={titles} stateOf={stateOf} go={go} />
      </header>

      <div className="lesson-body">
        <StepOutline titles={titles} stateOf={stateOf} go={go} />
        <article className="lesson-page" aria-labelledby={titleId} key={`${data.id}-${page}`}>
          <p className="lesson-count">
            {check ? (
              "Self-check"
            ) : (
              <>
                Step <span className="lesson-num">{pad(page + 1)}</span> of{" "}
                <span className="lesson-num" data-total="">
                  {pad(data.steps.length)}
                </span>
              </>
            )}
          </p>
          <h3 id={titleId}>{titles[page]}</h3>
          {step ? (
            <>
              {resolved ? <LabLink resolved={resolved} lab={lab} /> : null}
              <Prose body={step.body} onTerm={showTerm} />
              {step.tryIt ? <TryIt tryIt={step.tryIt} lab={lab} onTerm={showTerm} /> : null}
            </>
          ) : (
            <Check lesson={data} onTerm={showTerm} />
          )}
        </article>
      </div>

      {/* Back, and on: the next button says where it goes. The ← and → keys are said on the buttons, not as a row of
          hints. On the self-check, on is the next lesson. */}
      <footer className="lesson-nav">
        <div className="lesson-nav-inner">
          {page > 0 ? (
            <Button
              size="sm"
              tone="ghost"
              onClick={() => go(page - 1)}
              aria-keyshortcuts="ArrowLeft"
              title="Previous (←)"
            >
              Previous
            </Button>
          ) : (
            <span />
          )}
          {page < pages - 1 ? (
            <div className="lesson-next">
              <p className="lesson-next-title">
                <span className="lesson-next-label">Up next</span> {titles[page + 1]}
              </p>
              <Button
                size="sm"
                tone="primary"
                onClick={() => go(page + 1)}
                aria-keyshortcuts="ArrowRight"
                title="Next (→)"
              >
                {page === pages - 2 ? "Check yourself" : "Next"}
              </Button>
            </div>
          ) : following ? (
            <div className="lesson-next">
              <p className="lesson-next-title">
                <span className="lesson-next-label">Lesson {pad(index + 2)}</span> {following.title}
              </p>
              <Button
                size="sm"
                tone="primary"
                onClick={() => openHere(lesson({ id: following.id, step: 0 }))}
              >
                Next lesson
              </Button>
            </div>
          ) : (
            <p className="lesson-next-title">The end of the course.</p>
          )}
        </div>
      </footer>
    </div>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

const NONE: number[] = [];

/** Every page's title: the steps', then the self-check's. */
const pageTitles = (data: LessonData) => [...data.steps.map((s) => s.title), "Check yourself"];

type PageState = "current" | "seen" | "ahead";

interface PagesNav {
  titles: string[];
  stateOf: (page: number) => PageState;
  go: (page: number) => void;
}

/** Where you are, for a narrow pane: a segment per step, lit as you read, and a last key for the self-check. */
function StepTrack({ titles, stateOf, go }: PagesNav) {
  const last = titles.length - 1;
  return (
    <ol className="lesson-track" aria-label="Pages">
      {titles.map((title, i) => (
        <li key={i} data-check={i === last ? "" : undefined}>
          <Tooltip content={i === last ? title : `${pad(i + 1)} · ${title}`}>
            <button
              type="button"
              className="lesson-seg"
              data-state={stateOf(i)}
              aria-label={i === last ? title : `Step ${i + 1}: ${title}`}
              aria-current={stateOf(i) === "current" ? "step" : undefined}
              onClick={() => go(i)}
            >
              {i === last ? <ListChecks aria-hidden size={14} strokeWidth={2} /> : null}
            </button>
          </Tooltip>
        </li>
      ))}
    </ol>
  );
}

/** Where you are, for a wide pane: the steps by name, down the side of the page. */
function StepOutline({ titles, stateOf, go }: PagesNav) {
  const last = titles.length - 1;
  return (
    <nav className="lesson-outline" aria-label="Pages">
      <ol>
        {titles.map((title, i) => (
          <li key={i}>
            <button
              type="button"
              className="lesson-outline-item"
              data-state={stateOf(i)}
              aria-current={stateOf(i) === "current" ? "step" : undefined}
              onClick={() => go(i)}
            >
              <span className="lesson-outline-num" aria-hidden>
                {i === last ? <ListChecks size={13} strokeWidth={2} /> : pad(i + 1)}
              </span>
              <span>{title}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * What this step puts in the lab, at the top of the step, where it is read first. Locked on while a pane beside the
 * lesson shows it; when none does (the lesson is alone or maximized), the way to put it there.
 */
function LabLink({ resolved, lab }: { resolved: Resolved; lab: Lab }) {
  const jali = useJali();
  if (!resolved.ok) {
    return (
      <Alert tone="warning" title="This step’s evidence is not available">
        {resolved.why} The lesson still reads on its own.
      </Alert>
    );
  }
  const on = lab.showing(resolved.ref);
  return (
    <aside className="lesson-lab" aria-label="In the lab" data-on={on ? "" : undefined}>
      <Reticle active={on} tag={on ? "Track" : undefined} tagAt="top-end">
        <span className="lesson-lab-frame">
          <Crosshair className="lesson-lab-icon" aria-hidden size={16} strokeWidth={1.75} />
          <span className="lesson-lab-text">
            <span className="lesson-lab-label">In the lab</span>
            <span className="lesson-lab-what">{labTitle(jali, resolved.ref)}</span>
          </span>
          {on ? (
            <span className="lesson-lab-state">Beside this lesson</span>
          ) : (
            <Button size="sm" tone="signal" onClick={() => lab.show(resolved.ref)}>
              Show in the lab
            </Button>
          )}
        </span>
      </Reticle>
    </aside>
  );
}

/** What the lab shows, by name: a packet with its capture's, which its short pane title leaves to the list. */
function labTitle(jali: Jali, ref: ObjectRef): string {
  const title = kindsOf(jali).title(ref);
  const at = packetOf(ref);
  return at ? `${title} · ${captureTitle(at.capture)}` : title;
}

const OSES: Os[] = ["macos", "linux", "windows"];

/** One labelled, copyable line per OS, the reader's own first. */
function Commands({ commands }: { commands: Record<Os, string> }) {
  const mine = guessOs(navigator.userAgent);
  const order = [mine, ...OSES.filter((o) => o !== mine)];
  return (
    <dl className="lesson-try-commands">
      {order.map((os) => (
        <div key={os} className="lesson-try-command">
          <dt>{OS_LABEL[os]}</dt>
          <dd>
            <CommandLine os={os} command={commands[os]} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function TryIt({
  tryIt,
  lab,
  onTerm,
}: {
  tryIt: NonNullable<StepData["tryIt"]>;
  lab: Lab;
  onTerm: (id: string) => void;
}) {
  const jali = useJali();
  const resolved = resolveTarget(tryIt.open, captureMark);
  return (
    <aside className="lesson-try" aria-label="Try it on your network">
      <Badge tone="flag">Try it on your network</Badge>
      <Prose body={tryIt.body} onTerm={onTerm} />
      {tryIt.commands ? <Commands commands={tryIt.commands} /> : null}
      {tryIt.result ? <Prose body={tryIt.result} onTerm={onTerm} /> : null}
      {resolved.ok ? (
        <Button size="sm" tone="signal" onClick={() => lab.show(resolved.ref)}>
          Open {kindsOf(jali).title(resolved.ref)}
        </Button>
      ) : null}
    </aside>
  );
}

function Check({ lesson, onTerm }: { lesson: LessonData; onTerm: (id: string) => void }) {
  return (
    <ol className="lesson-check">
      {lesson.check.map((q, i) => (
        <li key={i}>
          <Prose body={[q.q]} onTerm={onTerm} />
          <Collapsible label="Show the answer">
            <Prose body={q.a} onTerm={onTerm} />
          </Collapsible>
        </li>
      ))}
    </ol>
  );
}

export const lesson = definePane("lesson", {
  params: lessonParams,
  title: ({ id }) => lessonById(id)?.title ?? "Lesson",
  icon: GraduationCap,
  width: { min: 340, comfortable: 560, max: 760 },
  height: { min: 260 },
  Component: LessonView,
});
