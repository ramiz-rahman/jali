import { renderToString } from "react-dom/server";
import { makeApp } from "./app";

const App = makeApp();
export const html = renderToString(<App />);
