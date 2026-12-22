import { ArrowUpRightIcon, CaretRightIcon, CodeIcon, ListChecksIcon } from "@phosphor-icons/react";
import { nav, readingOrder } from "../site/nav";

// Keep the task index in the Guides reading order, but give it one permanent place in the menu.
const tasks = readingOrder.find((item) => item.path === "/guides/tasks")!;

export function Nav({ path }: { path: string }) {
  return (
    <nav className="nav" aria-label="Docs">
      <div className="nav-shortcuts">
        <a
          className="nav-shortcut"
          href={tasks.path}
          aria-current={path === tasks.path ? "page" : undefined}
        >
          <ListChecksIcon aria-hidden size={18} />
          {tasks.title}
        </a>
        <a className="nav-shortcut" href="/apps/playground/">
          <CodeIcon aria-hidden size={18} />
          Playground
          <ArrowUpRightIcon aria-hidden size={14} />
        </a>
      </div>
      {nav.map((section) => {
        const current = section.items.some((item) => item.path === path);
        const start = path === "/" && section === nav[0];
        return (
          <details key={section.title} className="nav-section" open={current || start}>
            <summary className="nav-heading">
              {section.title}
              <CaretRightIcon aria-hidden size={14} />
            </summary>
            <ul className="nav-list">
              {section.items
                .filter((item) => item !== tasks)
                .map((item) => (
                  <li key={item.path}>
                    <a
                      className="nav-link"
                      href={item.path}
                      aria-current={item.path === path ? "page" : undefined}
                    >
                      {item.title}
                    </a>
                  </li>
                ))}
            </ul>
          </details>
        );
      })}
    </nav>
  );
}
