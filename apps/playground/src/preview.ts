// This module is compiled separately and runs ONLY in the sandbox.
import { transform } from "sucrase";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import * as dom from "react-dom/client";
import * as core from "jali-release";
import * as adapter from "jali-release/react";
import * as features from "jali-release/features";
import * as persist from "jali-release/persist";
import * as url from "jali-release/url";
import * as testing from "jali-release/testing";
import base from "jali-release/base.css?raw";
import styles from "jali-release/styles.css?raw";

window.addEventListener("message", ({ source, data }) => {
  if (source !== window.parent || !["jali:dark", "jali:light"].includes(data)) return;
  const theme = data === "jali:dark" ? "dark" : "light";
  document.documentElement.dataset.previewTheme = theme;
  document.documentElement.style.colorScheme = theme;
});

function showError(reason: unknown) {
  const error = document.getElementById("error")!;
  error.hidden = false;
  error.textContent = reason instanceof Error ? reason.message : String(reason);
}
window.addEventListener("error", (e) => showError(e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => showError(e.reason));

function style(css: string) {
  const tag = document.createElement("style");
  tag.textContent = css;
  document.head.append(tag);
}

// A sandboxed frame can keep the OS preference after its parent switches.
// Keep Jali's surface and portal on the same palette as the preview document.
style(
  ":where(html[data-preview-theme]) :where([data-jali], [data-jali-layer]) { color-scheme: inherit; }",
);

const { code, css } = JSON.parse(document.getElementById("files")!.textContent);
const modules: Record<string, unknown> = {
  react,
  "react/jsx-runtime": jsx,
  "react-dom/client": dom,
  "jali-layout": core,
  "jali-layout/react": adapter,
  "jali-layout/features": features,
  "jali-layout/persist": persist,
  "jali-layout/url": url,
  "jali-layout/testing": testing,
};
const sheets: Record<string, string> = {
  "./app.css": css,
  "jali-layout/styles.css": styles,
  "jali-layout/base.css": base,
};

try {
  const output = transform(code, {
    transforms: ["typescript", "jsx", "imports"],
    jsxRuntime: "automatic",
    production: true,
    filePath: "main.tsx",
  });
  Object.assign(window, {
    exports: {},
    require(id: string) {
      if (Object.hasOwn(sheets, id)) return style(sheets[id]!);
      if (Object.hasOwn(modules, id)) return modules[id];
      throw new Error(
        "Preview cannot import " + id + ". Download the project to add dependencies.",
      );
    },
  });
  const script = document.createElement("script");
  script.textContent = output.code;
  document.body.append(script);
} catch (error) {
  showError(error);
}
