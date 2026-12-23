// This module is compiled separately and runs ONLY in the sandbox.
import { transform } from "sucrase";
import * as react from "react";
import * as jsx from "react/jsx-runtime";
import * as dom from "react-dom/client";
import * as core from "jali-release";
import * as adapter from "jali-release/react";
import * as lite from "jali-release/lite";
import * as compact from "jali-release/compact";
import * as vanilla from "jali-release/vanilla";
import * as page from "jali-release/page";
import * as features from "jali-release/features";
import * as docks from "jali-release/docks";
import * as floats from "jali-release/floats";
import * as persist from "jali-release/persist";
import * as url from "jali-release/url";
import * as palette from "jali-release/palette";
import * as settings from "jali-release/settings";
import * as chooser from "jali-release/chooser";
import * as rename from "jali-release/rename";
import * as popOut from "jali-release/pop-out";
import * as pressed from "jali-release/pressed";
import * as adapterKit from "jali-release/adapter";
import * as testing from "jali-release/testing";
import base from "jali-release/base.css?raw";
import styles from "jali-release/styles.css?raw";
import theme from "jali-release/theme.css?raw";
import liteCss from "jali-release/lite.css?raw";
import compactCss from "jali-release/compact.css?raw";
import pageCss from "jali-release/page.css?raw";
import docksCss from "jali-release/docks.css?raw";
import floatsCss from "jali-release/floats.css?raw";
import dialogsCss from "jali-release/dialogs.css?raw";
import shelfCss from "jali-release/shelf.css?raw";
import popOutCss from "jali-release/popout.css?raw";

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
// Keep Jali's surface, portal and Lite on the same palette as the preview document.
style(
  ":where(html[data-preview-theme]) :where([data-jali], [data-jali-layer], .jali-lite) { color-scheme: inherit; }",
);

const { code, css } = JSON.parse(document.getElementById("files")!.textContent);
const modules: Record<string, unknown> = {
  react,
  "react/jsx-runtime": jsx,
  "react-dom/client": dom,
  "jali-layout": core,
  "jali-layout/react": adapter,
  "jali-layout/lite": lite,
  "jali-layout/compact": compact,
  "jali-layout/vanilla": vanilla,
  "jali-layout/page": page,
  "jali-layout/features": features,
  "jali-layout/docks": docks,
  "jali-layout/floats": floats,
  "jali-layout/persist": persist,
  "jali-layout/url": url,
  "jali-layout/palette": palette,
  "jali-layout/settings": settings,
  "jali-layout/chooser": chooser,
  "jali-layout/rename": rename,
  "jali-layout/pop-out": popOut,
  "jali-layout/pressed": pressed,
  "jali-layout/adapter": adapterKit,
  "jali-layout/testing": testing,
};
const sheets: Record<string, string> = {
  "./app.css": css,
  "jali-layout/styles.css": styles,
  "jali-layout/base.css": base,
  "jali-layout/theme.css": theme,
  "jali-layout/lite.css": liteCss,
  "jali-layout/compact.css": compactCss,
  "jali-layout/page.css": pageCss,
  "jali-layout/docks.css": docksCss,
  "jali-layout/floats.css": floatsCss,
  "jali-layout/dialogs.css": dialogsCss,
  "jali-layout/shelf.css": shelfCss,
  "jali-layout/popout.css": popOutCss,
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
