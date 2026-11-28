/** The ladder: which conversation it draws, and how many round trips the request waited for. */
import { endpointLabel, ladderOf } from "./ladder";
import { ready } from "./testing";

describe("ladderOf", () => {
  it("counts TCP and TLS 1.3 as two round trips before the request", async () => {
    const m = ladderOf(await ready("tls13"));
    expect(m.phases.map((p) => p.label)).toEqual(["TCP handshake", "TLS 1.3 handshake"]);
    expect(m.rtt).toBeCloseTo(0.025, 3);
    expect(m.arrows.find((a) => a.n === m.request)?.label).toBe("Encrypted");
    expect(m.summary).toMatch(/after 2 round trips/);
    expect(m.arrows.slice(0, 4).map((a) => a.label)).toEqual([
      "SYN",
      "SYN, ACK",
      "ACK",
      "ClientHello",
    ]);
  });

  it("counts QUIC as one", async () => {
    const m = ladderOf(await ready("quic-h3"));
    expect(m.phases.map((p) => p.label)).toEqual(["QUIC + TLS 1.3 handshake"]);
    expect(m.summary).toMatch(/after 1 round trip /);
    expect(m.arrows[0]?.label).toBe("Initial · ClientHello");
    expect(m.arrows.find((a) => a.n === m.request)?.label).toBe("1-RTT");
  });

  it("draws plain HTTP's request after the TCP handshake, with the loss flagged", async () => {
    const m = ladderOf(await ready("tcp-lifecycle"));
    expect(m.phases).toHaveLength(1);
    expect(m.arrows.find((a) => a.n === m.request)?.label).toMatch(/^GET /);
    expect(m.arrows.filter((a) => a.flagged).map((a) => a.label)).toContain("Fast Retransmission");
  });

  it("finds the capturing host by what it does, not by how often its MAC appears", async () => {
    // Joining the network: the DHCP client is the host, named by its IPv4 address, its packets going out.
    const lan = ladderOf(await ready("home-lan"));
    expect(lan.left).toBe("192.168.1.23");
    expect(lan.arrows[0]).toMatchObject({ out: true, label: "Discover" });
    // One conversation, the server sending more: the client, on a high port to 443, is still the host.
    expect(ladderOf(await ready("quic-h3")).roles).toEqual(["Client", "Server"]);
  });

  it("shows a capture with no stream as this host and the network", async () => {
    const m = ladderOf(await ready("traceroute"));
    expect(m.left).toBe("192.168.1.23");
    expect(m.right).toBe("The network");
    expect(m.arrows).toHaveLength(11);
    expect(m.arrows[1]).toMatchObject({ out: false, label: "Time Exceeded", peer: "192.168.1.1" });
    expect(m.omitted).toBe(0);
  });

  describe("chapters", () => {
    const titles = (m: ReturnType<typeof ladderOf>) =>
      m.chapters.map((c) => `${c.title} ${m.arrows[c.from]?.n}-${m.arrows[c.to]?.n}`);

    it("tells a TCP connection as handshake, request, response, loss, the rest, teardown", async () => {
      expect(titles(ladderOf(await ready("tcp-lifecycle")))).toEqual([
        "TCP handshake 1-3",
        "Request 4-5",
        "Response 6-8",
        "Loss and recovery 9-16",
        "Response, continued 17-19",
        "Teardown 20-22",
      ]);
    });

    it("gives TLS 1.3 its own round trip, and QUIC one for both", async () => {
      expect(titles(ladderOf(await ready("tls13")))).toEqual([
        "TCP handshake 1-3",
        "TLS 1.3 handshake 4-11",
        "Request 12-13",
        "Response 14-17",
        "Teardown 18-20",
      ]);
      expect(titles(ladderOf(await ready("quic-h3")))).toEqual([
        "QUIC + TLS 1.3 handshake 1-4",
        "Request 5-5",
        "Response 6-9",
      ]);
    });

    it("splits a host's own traffic by what it is doing, and covers every packet", async () => {
      const lan = ladderOf(await ready("home-lan"));
      expect(lan.chapters.map((c) => c.title.split(" ·")[0])).toEqual([
        "DHCP",
        "ARP",
        "IPv6",
        "Ping",
      ]);
      for (const id of ["dns", "traceroute", "home-lan", "tcp-lifecycle", "tls13", "quic-h3"]) {
        const m = ladderOf(await ready(id));
        expect(m.chapters[0]?.from).toBe(0);
        expect(m.chapters.at(-1)?.to).toBe(m.arrows.length - 1);
        m.chapters.forEach((c, i) => expect(c.from).toBe(i ? (m.chapters[i - 1]?.to ?? 0) + 1 : 0));
      }
      expect(ladderOf(await ready("traceroute")).chapters.map((c) => c.title)).toEqual([
        "Traceroute · mapping the path",
      ]);
    });
  });
});

describe("endpointLabel", () => {
  it("writes an endpoint as address and port, bracketing IPv6 so the port stands apart", () => {
    expect(endpointLabel("10.0.0.2|443")).toBe("10.0.0.2:443");
    expect(endpointLabel("2001:db8::1|443")).toBe("[2001:db8::1]:443");
    expect(endpointLabel("10.0.0.2")).toBe("10.0.0.2");
  });
});
