import {
  type Icon,
  BookOpenIcon,
  NotePencilIcon,
  ColumnsIcon,
  DevicesIcon,
  TerminalWindowIcon,
  ShieldCheckIcon,
  ChartBarIcon,
  PaletteIcon,
  KeyboardIcon,
  TestTubeIcon,
  ArrowSquareInIcon,
  FeatherIcon,
  SidebarSimpleIcon,
  CardsIcon,
} from "@phosphor-icons/react";
import sheets from "./notes.css?raw";
import journal from "./journal.tsx?raw";
import journalCss from "./journal.css?raw";
import check from "./check-layout.tsx?raw";
import notes from "../../docs/src/samples/concepts/quickstart/complete.tsx?raw";
import draft from "../../docs/src/samples/concepts/quickstart/drafts.tsx?raw";
import noteCss from "../../docs/src/samples/concepts/quickstart/app.css?raw";
import split from "../../../tooling/compare/samples/jali.jsx?raw";
import editor from "./samples/editor.tsx?raw";
import editorCss from "./samples/editor.css?raw";
import dashboard from "./samples/report.tsx?raw";
import reportCss from "./samples/report.css?raw";
import base from "./samples/base.css?raw";
import lite from "./samples/lite.tsx?raw";
import liteCss from "./samples/lite.css?raw";
import docks from "./samples/docks.tsx?raw";
import docksCss from "./samples/docks.css?raw";
import floats from "./samples/floats.tsx?raw";
import manuscript from "./samples/manuscript.tsx?raw";
import paper from "./samples/manuscript.css?raw";
import draftCss from "./samples/draft.css?raw";
import testCss from "./samples/test.css?raw";
import teal from "../../docs/src/samples/guides/theming/teal.css?raw";

export type Files = { code: string; css: string };
// Each starter is presented as two editable files, regardless of its source paths.
const withStyles = (code: string) => 'import "./app.css";\n' + code;
type Example = Files & { id: string; icon: Icon; name: string; guide: string };
// Keep each guide's layout intact and include the editable illustration in main.tsx.
function withManuscript(source: string) {
  const code = source.replace("<textarea aria-label=", "<Manuscript title=");
  if (code === source) throw new Error("Expected a labelled note field in the layout sample");
  return (
    code.replace("<button onClick=", '<button className="action" onClick=') + "\n" + manuscript
  );
}
// Samples that import the illustration get it in main.tsx too: a project has one code file.
function inlined(source: string) {
  const code = source.replace('import { Manuscript } from "./manuscript";\n', "");
  if (code === source) throw new Error("Expected the sample to import Manuscript");
  return withStyles(code) + "\n" + manuscript;
}
// The comparison's sample is JavaScript. Here, and in the ZIP, it is TypeScript.
const panels = withManuscript(
  split
    .replace(
      'import "jali-layout/base.css";',
      'import "jali-layout/base.css";\nimport "./app.css";',
    )
    .replace('getElementById("root")', 'getElementById("root")!'),
);
const css = base + paper;

// These standalone TSX blocks are also checked by tooling/docs-check.mjs.
const migrations = import.meta.glob<string>("../../docs/src/docs/migrate/*.mdx", {
  query: "?raw",
  import: "default",
  eager: true,
});
function migration(id: string, name: string): Example {
  const source = migrations["../../docs/src/docs/migrate/" + id + ".mdx"]!;
  const code = source.split("```tsx\n")[1]?.split("```")[0];
  if (!code) throw new Error("Missing migration example for " + id);
  return {
    id,
    icon: ArrowSquareInIcon,
    name,
    guide: "/migrate/" + id,
    code: withManuscript(code),
    css,
  };
}

export const exampleGroups: { label: string; items: Example[] }[] = [
  {
    label: "Start here",
    items: [
      {
        id: "journal",
        icon: BookOpenIcon,
        name: "Travel journal",
        guide: "/learn/opening-and-linking",
        code: withStyles(journal),
        css: journalCss,
      },
      {
        id: "notes",
        icon: NotePencilIcon,
        name: "Open a note",
        guide: "/get-started/quickstart",
        code: notes.replace(
          '<div className="note">',
          '<div className="note"><h1>Note {params.id}</h1><p>Open another note beside this one.</p>',
        ),
        css: noteCss + sheets,
      },
    ],
  },
  {
    label: "Layout recipes",
    items: [
      {
        id: "lite",
        icon: FeatherIcon,
        name: "Fixed panes with Lite",
        guide: "/get-started/quickstart#fixed-panes-with-lite",
        code: inlined(lite),
        css: css + liteCss,
      },
      {
        id: "split",
        icon: ColumnsIcon,
        name: "Resizable panels",
        guide: "/recipes/resizable-panels",
        code: panels,
        css,
      },
      {
        id: "fold",
        icon: DevicesIcon,
        name: "Responsive panes",
        guide: "/recipes/responsive-panes",
        code: panels.replace("min: 300", "min: 400"),
        css,
      },
      {
        id: "editor",
        icon: TerminalWindowIcon,
        name: "Files and terminal",
        guide: "/recipes/editor-layout",
        code: withStyles(editor),
        css: base + editorCss,
      },
      {
        id: "draft",
        icon: ShieldCheckIcon,
        name: "Protect a draft",
        guide: "/recipes/preserve-state",
        code: draft.replace(
          "<textarea value=",
          '<textarea placeholder="Write a thought, then try closing this pane…" value=',
        ),
        css: noteCss + draftCss,
      },
      {
        id: "docks",
        icon: SidebarSimpleIcon,
        name: "Docked comments",
        guide: "/learn/docks",
        code: inlined(docks),
        css: css + docksCss,
      },
      {
        id: "floats",
        icon: CardsIcon,
        name: "Floating panes",
        guide: "/reference/features#floats",
        code: inlined(floats),
        css,
      },
      {
        id: "dashboard",
        icon: ChartBarIcon,
        name: "Sales dashboard",
        guide: "/recipes/save-dashboard",
        code: withStyles(dashboard),
        css: base + reportCss,
      },
    ],
  },
  {
    label: "Guides",
    items: [
      {
        id: "theme",
        icon: PaletteIcon,
        name: "Teal theme",
        guide: "/guides/theming",
        code: panels,
        css: teal + "\n" + css,
      },
      {
        id: "keys",
        icon: KeyboardIcon,
        name: "Keyboard shortcuts",
        guide: "/guides/commands-and-keys",
        code: notes
          .replace(
            '<div className="note">',
            '<div className="note"><h1>Note {params.id}</h1><p>Close a pane with <kbd>Mod + K</kbd> then <kbd>Mod + X</kbd>. Use Command on Mac or Ctrl elsewhere.</p>',
          )
          .replace(
            "panes: [note],",
            'panes: [note],\n  keyboard: { keymap: { "pane.close": "Mod+K Mod+X" } },',
          ),
        css: noteCss + sheets,
      },
      {
        id: "test",
        icon: TestTubeIcon,
        name: "Test a layout",
        guide: "/guides/testing",
        code: withStyles(check),
        css: testCss,
      },
    ],
  },
  {
    label: "Migration",
    items: [
      migration("dockview", "From Dockview"),
      migration("flexlayout", "From FlexLayout"),
      migration("golden-layout", "From Golden Layout"),
      migration("react-resizable-panels", "From React Resizable Panels"),
    ],
  },
];
export const examples = exampleGroups.flatMap((group) => group.items);
