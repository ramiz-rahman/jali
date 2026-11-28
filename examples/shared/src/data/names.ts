/** What one row of a table is called: "order" for orders, "launch" for launches, "category" for categories. */
export function singular(name: string): string {
  if (name.endsWith("ies")) return name.replace(/ies$/, "y");
  if (/(ch|sh|ss|x)es$/.test(name)) return name.replace(/es$/, "");
  return name.replace(/s$/, "");
}
