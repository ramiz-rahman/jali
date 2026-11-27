/**
 * Data Studio's database, in a worker of its own: Postgres starts and GCAT's rows load here, off the page's thread
 * (main.tsx passes this worker to createDataLayer). See examples/shared/src/data/worker.ts.
 */
import { serveDataset } from "@jali-examples/shared/data/worker";
import { gcat } from "./gcat";

serveDataset(gcat);
