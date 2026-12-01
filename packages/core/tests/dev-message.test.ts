/**
 * Development messages (src/dev-message.ts): each says its code and links to where the troubleshooting page explains
 * it. Every code is said somewhere, and explained there.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { devMessage } from "../src/dev-message";

const root = join(import.meta.dirname, "../../..");
const codes = [
  ...readFileSync(join(root, "packages/core/src/dev-message.ts"), "utf8").matchAll(
    /\| "(J\d{3})"/g,
  ),
].map((m) => m[1]!);
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory()
      ? files(p)
      : /\.tsx?$/.test(f) && !/\.test\./.test(f)
        ? [p]
        : [];
  });

describe("development messages", () => {
  it("say their code and where it is explained", () => {
    expect(devMessage("J103", "the panes measure 0 pixels high")).toBe(
      "Jali J103: the panes measure 0 pixels high (https://jali.ramizrahman.com/guides/troubleshooting#j103)",
    );
  });

  it("are each said somewhere, and explained on the troubleshooting page", () => {
    expect(codes.length).toBeGreaterThan(10);
    const source = ["packages/core/src", "packages/react/src"]
      .flatMap((d) => files(join(root, d)))
      .filter((f) => !f.endsWith("dev-message.ts"))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const page = readFileSync(join(root, "apps/docs/src/docs/guides/troubleshooting.mdx"), "utf8");
    expect(codes.filter((c) => !source.includes(`"${c}"`))).toEqual([]);
    expect(codes.filter((c) => !page.includes(`id="${c.toLowerCase()}"`))).toEqual([]);
  });
});
