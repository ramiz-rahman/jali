/**
 * What search reads (/search.json, src/pages/search.json.ts): each public page's title, summary and the headings and
 * reference entries on it, with their real ids, in reading order. A few KB gzipped, instead of every page's source.
 */
import type { TocEntry } from "../shell/collect";

interface SearchPage {
  path: string;
  title: string;
  summary: string;
  section?: string | undefined;
  parameters?: string[] | undefined;
  headings: { id: string; text: string; entry?: boolean }[];
}

export interface SearchIndex {
  pages: SearchPage[];
}

/** A page's headings as the index keeps them: without their level, and `entry` only on a reference entry. */
export const searchHeadings = (headings: TocEntry[]): SearchPage["headings"] =>
  headings.map(({ id, text, entry }) => (entry ? { id, text, entry } : { id, text }));

/** One thing search found: a page, a heading on one, or a reference entry. */
export interface Hit {
  key: string;
  href: string;
  title: string;
  /** A page's summary; for a heading or an entry, the page it is on. */
  detail: string;
  kind: "page" | "heading" | "entry";
}

/** The words of a query, as the search matches them (and as the dialog marks them in what it found). */
export const searchTerms = (q: string): string[] => q.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * What `q` finds, best first: every word must be in the text; a title counts most, then a reference entry's name,
 * a heading, a summary; text that starts with the first word counts double. With no words, the first pages.
 */
export function searchIndex(data: SearchIndex, q: string): Hit[] {
  const terms = searchTerms(q);
  const page = (p: SearchPage): Hit => ({
    key: p.path,
    href: p.path,
    title: p.title,
    detail: p.summary,
    kind: "page",
  });
  if (!terms.length) return data.pages.slice(0, 8).map(page);
  const hits: (Hit & { score: number })[] = [];
  const score = (text: string, w: number) => {
    const t = text.toLowerCase();
    if (!terms.every((x) => t.includes(x))) return 0;
    return w * (t.startsWith(terms[0]!) ? 2 : 1);
  };
  for (const p of data.pages) {
    const s = score(p.title, 6) + score(p.summary, 2) + score(`${p.title} ${p.summary}`, 1);
    if (s) hits.push({ ...page(p), score: s });
    hits.push(...parameterHits(p, terms));
    hits.push(...headingHits(p, score));
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 12);
}

// Match the field itself or its full path. A search for just "createJali"
// should lead to the function, without listing all of its options.
function parameterHits(
  { path, title: detail, parameters = [] }: SearchPage,
  terms: string[],
): (Hit & { score: number })[] {
  return parameters.flatMap((id) => {
    const name = id.toLowerCase();
    const dot = name.indexOf(".");
    const symbol = name.slice(0, dot);
    const field = name.slice(dot + 1);
    if (!terms.every((term) => name.includes(term))) return [];
    if (terms.every((term) => symbol.includes(term))) return [];
    const href = `${path}#${id}`;
    const exact = terms.length === 1 && (terms[0] === field || terms[0] === name);
    return [{ key: href, href, title: id, detail, kind: "entry", score: exact ? 7 : 2 }];
  });
}

function headingHits(
  page: SearchPage,
  score: (text: string, weight: number) => number,
): (Hit & { score: number })[] {
  return page.headings.flatMap(({ id, text, entry }) => {
    const rank = score(text, entry ? 4 : 3);
    if (!rank) return [];
    const href = `${page.path}#${id}`;
    return [
      {
        key: href,
        href,
        title: text,
        detail: page.title,
        kind: entry ? "entry" : "heading",
        score: rank,
      },
    ];
  });
}
