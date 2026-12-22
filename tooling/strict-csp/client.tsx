import { hydrateRoot } from "react-dom/client";
import { makeApp } from "./app";
import "jali-layout/styles.css";
import "jali-layout/docks.css";
import "jali-layout/popout.css";
import "./app.css";

const App = makeApp();
hydrateRoot(document.getElementById("root")!, <App />, {
  // React then renders it all again in the browser, which hides what hydration left undone.
  onRecoverableError: (error) => console.error("not hydrated:", error),
});
