/**
 * "What to check": the assessment's signals, tallied, grouped by the three Cs of underwriting and the loan. A signal
 * that is one of the ratios the application qualifies on (credit score, DTI, reserves, LTV) shows as its gauge, so
 * the number, its limit and its verdict are said once, in the area they belong to.
 */
import { Loading } from "@jali-examples/shared/panes/shared/states";
import type { Assessment } from "../../model/assessment";
import type { Ratio } from "../../model/ratios";
import { AREAS, type Signal } from "../../model/signals";
import { plural } from "../../ui/format";
import { Gauge } from "../../ui/molecules/figures";
import { ToneIcon } from "../../ui/atoms/marks";

export function Checks({
  signals,
  tally,
  ratios,
}: Pick<Assessment, "signals" | "tally" | "ratios">) {
  return (
    <section className="ov-checks" aria-label="What to check" data-area="checks">
      <header className="ov-checks-head">
        <h3>What to check</h3>
        <span className="ov-tally">
          {tally.risk ? <span data-tone="risk">{plural(tally.risk, "issue")}</span> : null}
          {tally.warn ? <span data-tone="warn">{tally.warn} to look at</span> : null}
          {!tally.risk && !tally.warn && signals.length ? (
            <span data-tone="ok">Within guidelines</span>
          ) : null}
        </span>
      </header>
      {signals.length ? (
        <div className="ov-areas">
          {AREAS.map((a) => (
            <Area
              key={a.id}
              label={a.label}
              items={signals.filter((s) => s.area === a.id)}
              ratios={ratios}
            />
          ))}
        </div>
      ) : (
        <Loading />
      )}
    </section>
  );
}

/** One of the three Cs (or the loan): its signals, worst first; a ratio's signal as its gauge. */
function Area({ label, items, ratios }: { label: string; items: Signal[]; ratios: Ratio[] }) {
  if (!items.length) return null;
  return (
    // The area's worst signal (they come worst first) colours its rule, so a reader sees which C to look at.
    <div className="ov-area" data-tone={items[0]?.tone}>
      <h4>{label}</h4>
      <ul>
        {items.map((s) => {
          const ratio = ratios.find((r) => r.id === s.id);
          return (
            <li key={s.id} data-tone={s.tone} className={ratio ? "has-gauge" : undefined}>
              <ToneIcon tone={s.tone} />
              {ratio ? (
                <Gauge ratio={ratio} />
              ) : (
                <span>
                  <b>{s.text}</b>
                  {s.detail ? <span className="ov-detail">{s.detail}</span> : null}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
