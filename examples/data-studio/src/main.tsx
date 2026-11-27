import { createDataLayer } from "@jali-examples/shared/data";
import { start } from "@jali-examples/shared/start";
import { GCAT_CREDIT, gcat } from "./data/gcat";
import { createDataStudio, dataStudioOptions } from "./workspace";

start(
  createDataStudio(),
  { name: dataStudioOptions.name, credit: GCAT_CREDIT },
  // The database runs in a worker: the page draws and answers while Postgres starts and GCAT loads.
  createDataLayer(gcat, {
    worker: () => new Worker(new URL("./data/db.worker.ts", import.meta.url), { type: "module" }),
  }),
);
