#!/usr/bin/env node
/**
 * Writes packages/react/src/icons/default-paths.ts: the path of every icon Jali draws by default, copied from Phosphor
 * (`@phosphor-icons/react`, a dev dependency only, so no app installs it). To change an icon, edit SOURCES and run
 *
 *   pnpm icons
 *
 * `packages/react/tests/default-icons.test.ts` fails when the file and this script disagree.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = resolve(root, "packages/react/src/icons/default-paths.ts");

/** Jali's icon name → Phosphor's icon, alias/rotation of another icon, weight (regular unless said), or mirrored. */
export const SOURCES = {
  close: "X",
  maximise: "ArrowsOutSimple",
  restore: "ArrowsInSimple",
  fullScreen: "CornersOut",
  exitFullScreen: "CornersIn",
  tuck: "Minus",
  putBack: "ArrowUUpLeft",
  newTab: "Plus",
  more: "CaretDown",
  menu: "DotsThree",
  popOut: "PictureInPicture",
  current: "Check",
  fold: "ArrowsInLineHorizontal",
  grip: "DotsSix",
  follow: "LinkSimpleHorizontal",
  keep: "AnchorSimple",
  pin: "PushPin",
  // The cross in an activity dot is 8px: bold, since regular would be half a pixel.
  activityError: { icon: "X", weight: "bold" },
  // A pane, its title bar across the top: a bare square read as a checkbox.
  defaultKind: "Browser",
  // The peek keeps beside, on the right: the sidebar, mirrored.
  openBeside: { icon: "SidebarSimple", mirrored: true },
  addToTabs: "Stack",
  singleView: "Square",
  splitView: "SquareSplitHorizontal",
  // Identical to putBack (ArrowUUpLeft): reuse its path.
  back: { of: "putBack" },
  reset: "ArrowCounterClockwise",
  dropLeft: "ArrowLeft",
  // Rotated copies of dropLeft (ArrowLeft) around the 256×256 centre.
  dropRight: { of: "dropLeft", rotate: 180 },
  dropTop: { of: "dropLeft", rotate: 90 },
  dropBottom: { of: "dropLeft", rotate: 270 },
  dropSwap: "ArrowsLeftRight",
  dropTab: "PlusSquare",
};

/** Round coordinates in the 256×256 box to whole units (~0.06px at 16px). */
const compactPath = (d) =>
  d.replace(/-?\d*\.\d+/g, (n, at) => {
    const whole = String(Math.round(Number(n)));
    // A path runs numbers together where a sign or a point parts them (`-.26.25`): rounded, they need a comma.
    return /\d/.test(d[at - 1] ?? "") && !whole.startsWith("-") ? `,${whole}` : whole;
  });

async function phosphorPath(icon, weight) {
  const mod = await import(`@phosphor-icons/react/${icon}`);
  const svg = renderToStaticMarkup(createElement(mod[`${icon}Icon`], { weight }));
  const paths = [...svg.matchAll(/<path d="([^"]+)"><\/path>/g)].map((m) => m[1]);
  const rest = svg.replace(/<path d="[^"]+"><\/path>/g, "").replace(/<svg[^>]*>|<\/svg>/g, "");
  if (paths.length === 0 || rest) throw new Error(`${icon} (${weight}) is not only paths: ${svg}`);
  return compactPath(paths.join(""));
}

async function entryLines(name, source) {
  if (typeof source === "object" && "of" in source) {
    const { of, rotate = 0 } = source;
    return [
      `  /** Same shape as ${of}${rotate ? `, rotated ${rotate}°` : ""}. */`,
      `  ${name}: [${JSON.stringify(of)}, ${rotate}],`,
    ];
  }
  const {
    icon,
    weight = "regular",
    mirrored = false,
  } = typeof source === "string" ? { icon: source } : source;
  const label = weight === "regular" ? icon : `${icon}, ${weight}`;
  const d = await phosphorPath(icon, weight);
  const spec = mirrored ? `[${JSON.stringify(d)}, true]` : JSON.stringify(d);
  return [`  /** Phosphor's ${label}${mirrored ? ", mirrored" : ""}. */`, `  ${name}: ${spec},`];
}

/** The file's text. */
export async function generate() {
  const require = createRequire(import.meta.url);
  const { version } = JSON.parse(
    readFileSync(require.resolve("@phosphor-icons/react/package.json"), "utf8"),
  );
  const lines = [];
  for (const [name, source] of Object.entries(SOURCES))
    lines.push(...(await entryLines(name, source)));
  return [
    `/**`,
    ` * Jali's default icons: Phosphor's (https://phosphoricons.com, MIT, © 2020 Phosphor Icons; see THIRD_PARTY_NOTICES),`,
    ` * from @phosphor-icons/react ${version}, as the path data of a 256 by 256 box. Written by tooling/icons.mjs: edit`,
    ` * that script and run \`pnpm icons\`, not this file.`,
    ` */`,
    `import type { JaliIconName } from "./types";`,
    ``,
    `/** A path, a mirrored path, or \`[otherIcon, rotateDeg]\` reusing another icon's path. */`,
    `export type DefaultIconSpec = string | readonly [string, true] | readonly [JaliIconName, number];`,
    ``,
    `export const defaultIconPaths: Record<JaliIconName, DefaultIconSpec> = {`,
    ...lines,
    `};`,
    ``,
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, await generate());
  console.log(`wrote ${OUT}`);
}
