import { createDataLayer } from "@jali-examples/shared/data";
import { start } from "@jali-examples/shared/start";
import { GCAT_CREDIT, gcat } from "./data/gcat";
import { createDataStudio, dataStudioOptions } from "./workspace";

start(
  createDataStudio(),
  { name: dataStudioOptions.name, credit: GCAT_CREDIT },
  createDataLayer(gcat),
);
