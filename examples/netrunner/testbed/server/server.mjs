/**
 * The lab's stand-in for the Cloudflare hosts the Connection pane calls, with the headers it relies on (CORS,
 * Timing-Allow-Origin, Content-Length), each over the protocol the real one offers:
 *
 * - SPEED_IP: speed.cloudflare.com, HTTP/1.1 only (its ALPN offers nothing else, and it sends no Alt-Svc). So a
 *   browser opens a further connection for a request made while a transfer holds one.
 * - EDGE_IP: cloudflare-dns.com, one.one.one.one and M-Lab's locate service, HTTP/2.
 *
 * It also answers the reference measurement's upload (`/__up?skip=`), counting what arrived after the ramp-up.
 *
 * Not reproduced: Cloudflare's `cfL4` Server-Timing (the pane's TCP panel stays empty here), Alt-Svc (so the HTTP/3
 * experiment always stays on HTTP/2), and anycast (there is one server, and the router in front of it sets the path).
 */
import { createServer as createHttpsServer } from "node:https";
import { createSecureServer } from "node:http2";
import { readFileSync } from "node:fs";

const SPEED_IP = "10.231.2.10";
const EDGE_IP = "10.231.2.11";
const PORT = 443;
const CHUNK = Buffer.alloc(64 * 1024);
const MAX_BYTES = 4_000_000_000;
// Node's HTTP/2 default receive window is 64 KiB, which would cap uploads at 64 KiB per round trip. Cloudflare's is far
// larger, so the stand-in's is too: with the default, the lab would measure Node, not the link.
const WINDOW = 32 * 1024 * 1024;

const COMMON = {
  "access-control-allow-origin": "*",
  "timing-allow-origin": "*",
  "access-control-expose-headers": "server-timing, content-length",
  "cache-control": "no-store",
};

function trace(req) {
  const version = req.httpVersion === "2.0" ? "http/2" : `http/${req.httpVersion}`;
  return [
    "fl=lab",
    `h=${req.headers[":authority"] ?? req.headers.host ?? "lab"}`,
    `ip=${req.socket.remoteAddress?.replace(/^::ffff:/, "") ?? "0.0.0.0"}`,
    `ts=${(Date.now() / 1000).toFixed(3)}`,
    "visit_scheme=https",
    `uag=${req.headers["user-agent"] ?? ""}`,
    "colo=LAB",
    `http=${version}`,
    "loc=XX",
    "tls=TLSv1.3",
    "sni=plaintext",
    "warp=off",
    "kex=X25519",
    "",
  ].join("\n");
}

function download(req, res, bytes) {
  res.writeHead(200, {
    ...COMMON,
    "content-type": "application/octet-stream",
    "content-length": String(bytes),
  });
  let left = bytes;
  let closed = false;
  res.on("close", () => {
    closed = true;
  });
  const pump = () => {
    while (left > 0 && !closed) {
      const n = Math.min(left, CHUNK.length);
      left -= n;
      if (!res.write(n === CHUNK.length ? CHUNK : CHUNK.subarray(0, n))) {
        res.once("drain", pump);
        return;
      }
    }
    if (!closed) res.end();
  };
  pump();
}

/** Drains the body; with `skip`, reports the bytes that arrived from `skip` ms after the first byte to the last. */
function upload(req, res, skipMs) {
  let first;
  let last;
  let bytes = 0;
  let steady = 0;
  req.on("data", (chunk) => {
    const now = performance.now();
    first ??= now;
    last = now;
    bytes += chunk.length;
    if (skipMs !== undefined && now - first >= skipMs) steady += chunk.length;
  });
  req.on("end", () => {
    const body =
      skipMs === undefined
        ? ""
        : JSON.stringify({
            bytes,
            ms: first === undefined ? 0 : last - first,
            steadyBytes: steady,
            steadyMs: first === undefined ? 0 : Math.max(0, last - first - skipMs),
          });
    res.writeHead(200, { ...COMMON, "content-type": "application/json" });
    res.end(body);
  });
}

function handle(req, res) {
  const url = new URL(req.url, "https://lab");
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      ...COMMON,
      "access-control-allow-methods": "GET, POST, PUT, OPTIONS",
      "access-control-allow-headers": "*",
      "access-control-max-age": "86400",
    });
    res.end();
    return;
  }
  switch (url.pathname) {
    case "/cdn-cgi/trace":
      res.writeHead(200, { ...COMMON, "content-type": "text/plain" });
      res.end(trace(req));
      return;
    case "/__down": {
      const bytes = Math.min(
        MAX_BYTES,
        Math.max(0, Math.floor(Number(url.searchParams.get("bytes")) || 0)),
      );
      download(req, res, bytes);
      return;
    }
    case "/__up": {
      const skip = url.searchParams.get("skip");
      upload(req, res, skip === null ? undefined : Math.max(0, Number(skip) || 0));
      return;
    }
    case "/v2/nearest/ndt/ndt7": {
      // M-Lab's locate service, pointing every place at the lab's ndt server (the ndt service, on .12).
      const country = url.searchParams.get("country") ?? "LAB";
      const host = "wss://ndt-lab.measurement-lab.org/ndt/v7";
      res.writeHead(200, { ...COMMON, "content-type": "application/json" });
      res.end(
        JSON.stringify({
          results: [
            {
              machine: "ndt-lab.measurement-lab.org",
              location: { city: `Lab (${country})`, country },
              urls: {
                "wss:///ndt/v7/download": `${host}/download`,
                "wss:///ndt/v7/upload": `${host}/upload`,
              },
            },
          ],
        }),
      );
      return;
    }
    case "/dns-query":
      res.writeHead(200, { ...COMMON, "content-type": "application/dns-json" });
      res.end(
        JSON.stringify({
          Status: 0,
          Question: [{ name: url.searchParams.get("name") ?? "example.com", type: 1 }],
          Answer: [{ name: "example.com", type: 1, TTL: 300, data: "93.184.215.14" }],
        }),
      );
      return;
    default:
      res.writeHead(404, COMMON);
      res.end();
  }
}

const tls = { key: readFileSync("/srv/key.pem"), cert: readFileSync("/srv/cert.pem") };

createHttpsServer({ ...tls, ALPNProtocols: ["http/1.1"] }, handle).listen(PORT, SPEED_IP, () =>
  console.log(`speed (HTTP/1.1) on ${SPEED_IP}:${PORT}`),
);

const edge = createSecureServer({ ...tls, settings: { initialWindowSize: WINDOW } }, handle);
edge.on("session", (session) => session.setLocalWindowSize(WINDOW));
edge.listen(PORT, EDGE_IP, () => console.log(`edge (HTTP/2) on ${EDGE_IP}:${PORT}`));
