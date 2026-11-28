/** A lesson's last page: the self-check, each question with its answer folded under it. */
import { Collapsible } from "#src/vendor/cyberspec/components/ui/collapsible.tsx";
import type { Lesson as LessonData } from "#src/course/types.ts";
import { Prose } from "../prose";

export function Check({ lesson, onTerm }: { lesson: LessonData; onTerm: (id: string) => void }) {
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
