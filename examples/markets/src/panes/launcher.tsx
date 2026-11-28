/**
 * What Split (⌘\) and a tab strip's "+" open: choose what this pane shows. Type a symbol, then pick a view of it,
 * or pick something that isn't about one instrument.
 */
import { useState, type KeyboardEvent } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import { definePane, useLauncher, type PaneProps } from "jali-layout/react";
import { LISTS } from "../model/lists";
import { useMarket } from "../market/react";
import { blotter } from "./blotter";
import { curve } from "./curve";
import { news } from "./news";
import { INSTRUMENT_VIEWS, shows } from "./views";
import { watchlist } from "./watchlist";

function Launcher({ openHere, dismiss }: PaneProps) {
  const market = useMarket();
  const { recent, titleOf } = useLauncher();
  const [symbol, setSymbol] = useState("LMNA");
  const known = market.instrument(symbol);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      dismiss(); // an untouched launcher closes quietly
    }
  };

  return (
    <nav
      className="pane-body launcher"
      aria-label="Choose what this pane shows"
      onKeyDown={onKeyDown}
    >
      <section>
        <h3>An instrument</h3>
        <label className="launcher-symbol">
          <span>Symbol</span>
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase().trim())}
            list="launcher-symbols"
            autoFocus
            spellCheck={false}
            aria-invalid={!known}
          />
          <datalist id="launcher-symbols">
            {market.instruments.map((i) => (
              <option key={i.symbol} value={i.symbol}>
                {i.name}
              </option>
            ))}
          </datalist>
        </label>
        <p className="launcher-name">{known ? known.name : "No instrument by that symbol"}</p>
        <div className="launcher-grid">
          {INSTRUMENT_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              className="btn"
              disabled={!known || !shows(v, known)}
              onClick={() => openHere(v.make({ symbol }))}
            >
              {v.label}
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>The market</h3>
        <div className="launcher-grid">
          {LISTS.map((l) => (
            <button
              key={l.id}
              type="button"
              className="btn"
              onClick={() => openHere(watchlist({ list: l.id }))}
            >
              {l.name} list
            </button>
          ))}
          <button type="button" className="btn" onClick={() => openHere(curve())}>
            Yield curve
          </button>
          <button type="button" className="btn" onClick={() => openHere(news())}>
            Market news
          </button>
          <button type="button" className="btn" onClick={() => openHere(blotter())}>
            Blotter
          </button>
        </div>
      </section>
      {recent.length ? (
        <section>
          <h3>Recent</h3>
          <div className="launcher-grid">
            {recent.map((ref) => (
              <button
                key={JSON.stringify(ref)}
                type="button"
                className="btn"
                onClick={() => openHere(ref)}
              >
                {titleOf(ref)}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </nav>
  );
}

export const launcher = definePane("launcher", {
  title: "New pane",
  icon: PlusIcon,
  width: { min: 300 },
  height: { min: 240 },
  scratch: true,
  Component: Launcher,
});
