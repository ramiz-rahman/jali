/**
 * The app's own commands in ⌘K. The "…" ones ask for a place or a day, then make the change (`services.changes`)
 * or move the workspace (moves.ts).
 */
import type { Command, Jali } from "jali-layout";
import { themeCommand } from "@jali-examples/shared/theme";
import type { Services } from "../state/services";
import * as f from "../trip/format";
import type { Place } from "../trip/places";
import { summarise } from "../trip/summary";
import { createMoves } from "./moves";

/** Keys for the commands that have them. */
export const KEYMAP = { "trips.go": "Mod+K Mod+P", "trips.optimise": "Mod+K Mod+O" };

export function tripCommands(services: Services): Command[] {
  // The moves are only closures, so each run binds them to the Jali it is given.
  const moves = (jali: Jali) => createMoves(jali, services);
  const notAirport = { only: (p: Place) => p.category !== "airport" };
  return [
    {
      id: "trips.go",
      title: "Go to place…",
      group: "Trip",
      run: (jali) => {
        const m = moves(jali);
        m.askPlace("Go to place…", (p) => m.select(p.id, { open: true }), notAirport);
      },
    },
    {
      id: "trips.add",
      title: "Add to day…",
      group: "Trip",
      run: (jali) => {
        const m = moves(jali);
        m.askPlace("Add to day…", m.offer, notAirport);
      },
    },
    {
      id: "trips.optimise",
      title: "Optimise day…",
      group: "Trip",
      run: (jali) => {
        const m = moves(jali);
        const summary = summarise(services.plan.get());
        m.askDay(
          "Optimise day…",
          (n) => {
            services.changes.optimise(n);
            m.showDay(n);
          },
          {
            hint: (d) => {
              const saved = summary.day(d.n)?.best.savedMin ?? 0;
              return saved > 0 ? `saves ${f.minutes(saved)}` : "already quickest";
            },
          },
        );
      },
    },
    {
      id: "trips.day",
      title: "Go to day…",
      group: "Trip",
      run: (jali) => {
        const m = moves(jali);
        m.askDay("Go to day…", m.showDay);
      },
    },
    {
      id: "trips.stay",
      title: "Stay at…",
      group: "Trip",
      run: (jali) =>
        moves(jali).askPlace("Stay at…", (p) => services.changes.stayAt(p.id), {
          only: (p) => p.category === "stay",
        }),
    },
    {
      id: "trips.undo",
      title: "Undo the last change to the plan",
      group: "Trip",
      run: () => services.changes.undo(),
    },
    {
      id: "trips.reset",
      title: "Reset the trip to the bundled plan",
      group: "Trip",
      run: () => services.changes.resetPlan(),
    },
    themeCommand("trips.theme"),
  ];
}
