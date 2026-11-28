/** Vite's "?raw" imports: a file's text, bundled with the code (the database's tables, src/data/gcat). */
declare module "*?raw" {
  const text: string;
  export default text;
}

/** Each pane kind's own stylesheet, imported beside it. */
declare module "*.css";
