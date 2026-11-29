/** A curated page's commands (page/engine.ts). */
import type { Env } from "../env";
import type { CommandDef } from "../commands/registry";
import { messagesOf } from "../state/messages";

/** The page's commands, in the palette after the layout commands: back to the page, its modes, opening and leaving
 *  it. A page-only app (no presets) is always on its page with nowhere to leave to, so it lists neither of those. */
export function pageCommands(env: Env): CommandDef[] {
  const page = env.page;
  const { commands: t, commandGroups: g } = messagesOf(env);
  const group = g.layout;
  return [
    { id: "page.back", title: t.pageBack(page?.name), group, step: "page.back" },
    { id: "page.reset", title: t.pageReset, group, step: "page.reset" },
    { id: "page.single", title: t.pageSingle, group, step: "page.setMode", args: () => ["single"] },
    { id: "page.split", title: t.pageSplit, group, step: "page.setMode", args: () => ["split"] },
    ...(env.presets.length
      ? ([
          { id: "page.open", title: t.pageOpen(page?.name), group, step: "page.open" },
          {
            id: "page.leave",
            title: t.pageLeave(env.name, page?.name),
            group,
            step: "page.leave",
          },
        ] satisfies CommandDef[])
      : []),
  ];
}
