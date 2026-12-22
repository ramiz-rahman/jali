import { zipSync, strToU8, strFromU8, deflateSync, inflateSync } from "fflate";
import manifest from "../package.json";
import type { Files } from "./samples";

export const version = manifest.dependencies["jali-release"].split("@").at(-1)!;
const limit = 65536;

export function share(files: Files) {
  const bytes = strToU8(JSON.stringify(files));
  if (bytes.length > limit)
    throw new Error("Project too large for a link. Download a ZIP instead.");
  const url = new URL(location.href);
  url.hash = "code=" + btoa(String.fromCharCode(...deflateSync(bytes)));
  return url.href;
}

export function readLink(hash: string): Files {
  if (!hash.startsWith("#code=") || hash.length > 100000) throw new Error("Invalid link");
  const bytes = Uint8Array.from(atob(hash.slice(6)), (c) => c.charCodeAt(0));
  const data = inflateSync(bytes, { out: new Uint8Array(limit + 1) });
  if (data.length > limit) throw new Error("Invalid size");
  return parseFiles(strFromU8(data));
}

function parseFiles(json: string): Files {
  const { code, css } = JSON.parse(json);
  if (typeof code !== "string" || typeof css !== "string") throw new Error("Invalid files");
  return { code, css };
}

export function download(files: Files) {
  const pkg = {
    name: "jali-playground",
    private: true,
    type: "module",
    scripts: { dev: "vite", build: "tsc && vite build" },
    dependencies: { "jali-layout": version, react: "^19.0.0", "react-dom": "^19.0.0" },
    devDependencies: {
      vite: "^7.0.0",
      "@vitejs/plugin-react": "^5.0.0",
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0",
      typescript: "^5.9.0",
    },
  };
  const tsconfig = {
    compilerOptions: {
      target: "ES2022",
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      module: "ESNext",
      moduleResolution: "bundler",
      jsx: "react-jsx",
      types: ["vite/client"],
      strict: true,
      skipLibCheck: true,
      noEmit: true,
    },
    include: ["src"],
  };
  const zip = zipSync({
    "src/main.tsx": strToU8(files.code),
    "src/app.css": strToU8(files.css),
    "package.json": strToU8(JSON.stringify(pkg, null, 2)),
    "tsconfig.json": strToU8(JSON.stringify(tsconfig, null, 2)),
    "index.html": strToU8(
      '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><title>Jali</title><div id="root"></div><script type="module" src="/src/main.tsx"></script></html>',
    ),
    "vite.config.ts": strToU8(
      'import react from "@vitejs/plugin-react";\nexport default { plugins: [react()] };\n',
    ),
    "README.md": strToU8("Run npm install followed by npm run dev.\n"),
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: "application/zip" }));
  link.download = "jali-playground.zip";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
