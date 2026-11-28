# Connection test bed

Runs the Connection pane's speed test over links whose speed, delay, loss and router queue are set exactly, next to
a reference measurement over the same path, so you can see how far the pane's numbers are from the truth.

```
client 10.231.1.10 ── lan ── router ── wan ── server 10.231.2.10
Chromium + reference         the bottleneck     stand-in for speed.cloudflare.com
```

- **client** runs Chromium (Playwright) on the pane's own measurement code, `src/live/connection.ts`, built into a
  bare page from `harness/`. Chromium resolves `speed.cloudflare.com`, `cloudflare-dns.com` and `one.one.one.one` to
  the server, so the code runs unchanged.
- **router** is the bottleneck: `tbf` at the link rate with a set queue (a plain home router, which bloats), or `cake`
  (smart queue management). Its egress toward the client is the download; toward the server, the upload.
- **server** serves the endpoints the pane calls, with the same CORS and timing headers, over the protocol each real
  host offers: `speed.cloudflare.com` over HTTP/1.1 only (as Cloudflare's does), `cloudflare-dns.com` and
  `one.one.one.one` over HTTP/2. The protocol matters: over HTTP/2, a latency probe to the speed host would share the
  transfer's connection and wait behind it; over HTTP/1.1 the browser gives it a connection of its own.
- Each end's egress adds half the round trip, and any loss, with `netem`.

The **reference** runs in the client container over the same path: 10 s per direction on two connections (as the app
uses), rated over the last 8 s (after
TCP's ramp-up), counted where the bytes arrive, with latency probed on a separate connection while the transfer runs.

## Run it

Needs Docker; on macOS, OrbStack. From the repository root:

```sh
node examples/netrunner/testbed/run.mjs                # every scenario
node examples/netrunner/testbed/run.mjs cable lossy    # the named ones
node examples/netrunner/testbed/run.mjs --repeat 3     # each three times
```

The first run builds the images. A full pass takes about ten minutes. Each run writes a table and the raw samples to
`results/` (not committed). The containers stay up between runs; remove them with
`docker compose -f examples/netrunner/testbed/compose.yaml down`.

## The M-Lab comparison

`--mlab` checks the pane's other test, Around the world (`src/live/mlab.ts`), instead of the main one:

```sh
node examples/netrunner/testbed/run.mjs --mlab
```

The **ndt** service is M-Lab's own server (`measurementlab/ndt-server`), in the server's network on `10.231.2.12`, so
behind the same router and shaping. The server answers M-Lab's locate service, pointing every place at it, so nothing
reaches M-Lab and nothing is published. The reference uses one connection here, as ndt7 does. The table adds the round
trip the server's kernel saw next to the one the scenario set. M-Lab's image is amd64 only, so on an Apple silicon Mac
it runs emulated, and the container can't enable BBR, which M-Lab's servers use; the lab's server runs CUBIC.

## Scenarios

| Id          | Down/up (Mbps) | Round trip | Loss | Router queue |
| ----------- | -------------- | ---------- | ---- | ------------ |
| `dsl`       | 20/5           | 30 ms      |      | 50 ms        |
| `cable`     | 100/20         | 20 ms      |      | 50 ms        |
| `fiber-500` | 500/500        | 10 ms      |      | 20 ms        |
| `gigabit`   | 1000/1000      | 5 ms       |      | 10 ms        |
| `long-rtt`  | 50/10          | 150 ms     |      | 50 ms        |
| `lossy`     | 50/10          | 40 ms      | 1%   | 50 ms        |
| `bloated`   | 50/10          | 20 ms      |      | 300 ms       |
| `sqm`       | 50/10          | 20 ms      |      | cake         |

They're in `SCENARIOS` at the top of `run.mjs`.

## Reading the table

- **Down/Up ref** is the link's real TCP goodput: about 95% of the router's rate, after Ethernet, IP, TCP and TLS
  framing. Compare the app against the reference, not against the configured rate.
- **App/ref** is the pane's headline rate as a share of the reference.
- **+Loaded** is the worse direction's median latency under load less the idle median: how much the router's queue,
  or anything else, adds while the link is full. The **grades** apply the pane's scale to both.

## What the lab doesn't reproduce

- The internet between you and Cloudflare: the lab has no cross traffic, so it shows the measurement's own error, not
  a real network's variance. Cross-check real networks against `networkQuality` (macOS), the Ookla CLI or fast.com.
- HTTP/3: the server has no QUIC and sends no Alt-Svc, so the pane's HTTP/3 experiment always reports HTTP/2.
- Cloudflare's `cfL4` Server-Timing, so the pane's TCP panel stays empty.
- Cloudflare's servers' congestion control and tuning. The server uses Linux's default (CUBIC), a 32 MiB HTTP/2
  receive window (Node's 64 KiB default would cap uploads), and Cloudflare's published `tcp_notsent_lowat`.
- A native client's ceiling: the containers share the Mac's CPUs, so very high rates measure the machine as much as
  the code. The reference shows where that ceiling is.
