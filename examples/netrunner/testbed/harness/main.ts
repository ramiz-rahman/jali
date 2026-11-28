/**
 * The page the test bed's browser opens: the Connection pane's own run (src/live/connection.ts), with no UI around it,
 * summarised the way the pane summarises it.
 */
import { connectionStore, runConnection } from "../../src/live/connection.ts";
import { bufferbloat, bufferGrade } from "../../src/live/connection-model.ts";
import { mlabStore, runMlab } from "../../src/live/mlab.ts";

async function run() {
  await runConnection();
  const s = connectionStore.get();
  const bloat = bufferbloat(s.idle, s.downloadLatency, s.uploadLatency);
  return {
    status: s.status,
    errors: s.errors,
    probe: s.probe?.host,
    transfers: s.transfers,
    download: s.transfers.download?.rate,
    upload: s.transfers.upload?.rate,
    idle: bloat.idle,
    loadedDown: bloat.down,
    loadedUp: bloat.up,
    worst: bloat.worst,
    grade: bloat.worst === undefined ? undefined : bufferGrade(bloat.worst),
    h3: s.h3,
  };
}

/** The M-Lab comparison against the nearest server (the lab's ndt service), as run.mjs's table reads it. */
async function world() {
  await runMlab(["nearest"]);
  const r = mlabStore.get().results[0];
  return {
    errors: r?.error ? [r.error] : [],
    download: r?.download?.rate,
    upload: r?.upload?.rate,
    rtt: r?.rtt,
    transfers: { download: r?.download, upload: r?.upload },
  };
}

(window as unknown as { lab: { run: typeof run; world: typeof world } }).lab = { run, world };
