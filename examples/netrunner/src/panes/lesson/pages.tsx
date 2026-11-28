/**
 * Where you are in a lesson and where it goes: a track of segments for a narrow pane, an outline of the steps by name
 * for a wide one, and the way back and on at its foot.
 */
import { ListChecks } from "lucide-react";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Tooltip } from "#src/vendor/cyberspec/components/ui/tooltip.tsx";
import { LESSONS } from "#src/course/lessons/index.ts";
import type { Lesson as LessonData } from "#src/course/types.ts";
import { pad2 } from "#src/format.ts";

/** Every page's title: the steps', then the self-check's. */
export const pageTitles = (data: LessonData) => [
  ...data.steps.map((s) => s.title),
  "Check yourself",
];

type PageState = "current" | "seen" | "ahead";

interface PagesNav {
  titles: string[];
  stateOf: (page: number) => PageState;
  go: (page: number) => void;
}

/** Where you are, for a narrow pane: a segment per step, lit as you read, and a last key for the self-check. */
export function StepTrack({ titles, stateOf, go }: PagesNav) {
  const last = titles.length - 1;
  return (
    <ol className="lesson-track" aria-label="Pages">
      {titles.map((title, i) => (
        <li key={i} data-check={i === last ? "" : undefined}>
          <Tooltip content={i === last ? title : `${pad2(i + 1)} · ${title}`}>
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

/** What comes after this page: the next step, or on the self-check the next lesson, or the end of the course. */
function Onward({
  page,
  titles,
  index,
  go,
  openLesson,
}: {
  page: number;
  titles: string[];
  index: number;
  go: (page: number) => void;
  openLesson: (id: string) => void;
}) {
  const following = LESSONS[index + 1];
  if (page < titles.length - 1) {
    return (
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
          Next
        </Button>
      </div>
    );
  }
  if (!following) return <p className="lesson-next-title">The end of the course.</p>;
  return (
    <div className="lesson-next">
      <p className="lesson-next-title">
        <span className="lesson-next-label">Lesson {pad2(index + 2)}</span> {following.title}
      </p>
      <Button size="sm" tone="primary" onClick={() => openLesson(following.id)}>
        Next lesson
      </Button>
    </div>
  );
}

/**
 * Back, and on: the next button says where it goes. The ← and → keys are said on the buttons, not as a row of
 * hints. On the self-check, on is the next lesson (`index` is this lesson's in the course).
 */
export function LessonNav(props: {
  page: number;
  titles: string[];
  index: number;
  go: (page: number) => void;
  openLesson: (id: string) => void;
}) {
  const { page, go } = props;
  return (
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
        <Onward {...props} />
      </div>
    </footer>
  );
}

/** Where you are, for a wide pane: the steps by name, down the side of the page. */
export function StepOutline({ titles, stateOf, go }: PagesNav) {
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
                {i === last ? <ListChecks size={13} strokeWidth={2} /> : pad2(i + 1)}
              </span>
              <span>{title}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
