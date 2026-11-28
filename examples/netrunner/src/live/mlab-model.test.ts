/** M-Lab's replies and ndt7's rules, from recorded shapes: these tests never request the network. */
import {
  locateUrl,
  MLAB,
  mostBytes,
  nextMessage,
  parseLocate,
  parseMeasurement,
  PLACES,
  serverWindows,
} from "./mlab-model";

/** A locate reply as M-Lab sends it, with the access tokens shortened. */
const LOCATE = JSON.stringify({
  results: [
    {
      machine: "mlab2-fra04.mlab-oti.measurement-lab.org",
      location: { city: "Frankfurt", country: "DE" },
      urls: {
        "wss:///ndt/v7/download":
          "wss://ndt-mlab2-fra04.mlab-oti.measurement-lab.org/ndt/v7/download?access_token=t",
        "wss:///ndt/v7/upload":
          "wss://ndt-mlab2-fra04.mlab-oti.measurement-lab.org/ndt/v7/upload?access_token=t",
        "ws:///ndt/v7/download":
          "ws://ndt-mlab2-fra04.mlab-oti.measurement-lab.org/ndt/v7/download",
      },
    },
  ],
});

describe("M-Lab's locate service", () => {
  it("asks for the nearest server, or the nearest to a country, and names the client", () => {
    const nearest = new URL(locateUrl(PLACES[0]!));
    expect(nearest.searchParams.has("country")).toBe(false);
    expect(nearest.searchParams.get("client_name")).toBe(MLAB.clientName);
    const de = PLACES.find((p) => p.id === "DE")!;
    expect(new URL(locateUrl(de)).searchParams.get("country")).toBe("DE");
  });
  it("reads the first server and its secure test URLs", () => {
    expect(parseLocate(LOCATE)).toEqual({
      machine: "mlab2-fra04.mlab-oti.measurement-lab.org",
      city: "Frankfurt",
      country: "DE",
      download: "wss://ndt-mlab2-fra04.mlab-oti.measurement-lab.org/ndt/v7/download?access_token=t",
      upload: "wss://ndt-mlab2-fra04.mlab-oti.measurement-lab.org/ndt/v7/upload?access_token=t",
    });
  });
  it("rejects a reply without a server", () => {
    expect(() => parseLocate('{"results":[]}')).toThrow();
    expect(() =>
      parseLocate('{"error":{"title":"Too many periodic requests.","status":429}}'),
    ).toThrow();
  });
});

describe("ndt7 measurements", () => {
  it("reads the server's TCP figures in ms and bytes", () => {
    const text = JSON.stringify({
      Origin: "server",
      Test: "upload",
      TCPInfo: { ElapsedTime: 1_250_000, MinRTT: 41_500, BytesReceived: 3_000_000, BytesAcked: 0 },
    });
    expect(parseMeasurement(text)).toEqual({
      ms: 1250,
      minRtt: 41.5,
      bytesReceived: 3_000_000,
      bytesAcked: 0,
    });
  });
  it("ignores messages without TCP figures, and figures that aren't numbers", () => {
    expect(parseMeasurement('{"AppInfo":{"NumBytes":1}}')).toBeUndefined();
    expect(parseMeasurement("not json")).toBeUndefined();
    expect(parseMeasurement('{"TCPInfo":{"MinRTT":"x","ElapsedTime":-1}}')).toEqual({
      ms: undefined,
      minRtt: undefined,
      bytesReceived: undefined,
      bytesAcked: undefined,
    });
  });
  it("grows upload messages as the spec's appendix does", () => {
    expect(nextMessage(MLAB.firstMessage, MLAB.firstMessage)).toBe(MLAB.firstMessage);
    expect(nextMessage(MLAB.firstMessage, 16 * MLAB.firstMessage + 1)).toBe(2 * MLAB.firstMessage);
    expect(nextMessage(MLAB.largestMessage, 1e12)).toBe(MLAB.largestMessage);
  });
  it("turns the server's counts into windows, between its measurements", () => {
    // 1 MB every 250 ms: 32 Mbps.
    const samples = Array.from({ length: 8 }, (_, i) => ({
      ms: (i + 1) * 250,
      bytes: (i + 1) * 1e6,
    }));
    expect(serverWindows(samples)).toEqual([32, 32, 32, 32]);
    // Measurements off the window boundaries are read in a straight line.
    expect(
      serverWindows([
        { ms: 400, bytes: 1.6e6 },
        { ms: 1100, bytes: 4.4e6 },
      ]),
    ).toEqual([32, 32]);
    expect(serverWindows([])).toEqual([]);
  });
  it("bounds what a run can use", () => {
    expect(mostBytes(4)).toBe(4 * 2 * MLAB.maxBytes);
  });
});
