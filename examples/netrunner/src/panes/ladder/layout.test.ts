/** The ladder's rows: time as space, so a round trip draws its V. */
import { ladderOf } from "#src/packets/ladder.ts";
import { ready } from "#src/packets/testing.ts";
import { planRows, ROW } from "./layout";

/** Each row's centre, as the log stacks them (chapter headers left out: they add space, never take it). */
const centres = (plan: ReturnType<typeof planRows>) => {
  let y = 0;
  return plan.rows.map((r, i) => (y += (i ? ROW : 0) + r.space));
};

describe("planRows", () => {
  it("spaces a handshake's question and answer two drops apart, so the arrows meet at the far side", async () => {
    const m = ladderOf(await ready("tcp-lifecycle"));
    const plan = planRows(m.arrows, m.chapters, m.rtt);
    const y = centres(plan);
    // SYN leaves at row 0 and lands a drop below; SYN-ACK leaves a drop above its row.
    expect((y[1] ?? 0) - (y[0] ?? 0)).toBeCloseTo(2 * plan.drop, 0);
    expect(plan.rows[1]?.gap?.text).toBe("+25.0 ms");
  });

  it("keeps packets close together a row apart, and lets a chapter's header stand in for the gap", async () => {
    const m = ladderOf(await ready("tcp-lifecycle"));
    const plan = planRows(m.arrows, m.chapters, m.rtt);
    expect(plan.rows[2]).toMatchObject({ space: 0, starts: false });
    for (const c of m.chapters) expect(plan.rows[c.from]).toMatchObject({ space: 0, starts: true });
  });

  it("cuts a long pause on a host's own traffic short, and says how long it was", async () => {
    const m = ladderOf(await ready("dns"));
    const plan = planRows(m.arrows, m.chapters, m.rtt);
    expect(plan.rows[6]?.gap).toEqual({ text: "1.17 s later", cut: true });
    expect(plan.drop).toBeLessThan(ROW / 2);
  });
});
