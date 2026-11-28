/**
 * The app's moves on the workspace, bound once to its Jali and its services: select a place everywhere, clear it,
 * bring a day into view, offer a place to the plan, and ask for a day or a place in Jali's chooser. Every pane,
 * key and ⌘K command moves through these (components with `useMoves`, use-hub.ts), so the hub's convention
 * (hub.ts) holds wherever the person starts.
 *
 * A place the person picks is also a request to see it (`services.reveal`): the maps bring it into view. A layout,
 * a link or Back changes the selection without asking, so the maps keep their framing then.
 */
import type { Jali, NodeId, ObjectRef } from "jali-layout";
import type { Services } from "../state/services";
import { CITY, type CityId } from "../trip/cities";
import * as f from "../trip/format";
import { offerOf } from "../trip/offer";
import { CATEGORY_ONE, PLACES, type Place } from "../trip/places";
import { dayWith, type Day } from "../trip/plan";
import { dayListOf, dayPaneOf, followerOf, mapsOf, placePanesOf } from "./hub";
import { dayRef, KIND, placeRef } from "./refs";

export type Moves = ReturnType<typeof createMoves>;

export function createMoves(jali: Jali, services: Services) {
  /**
   * Show `ref` and bring it into view without reshaping the workspace: the pane that already shows it is focused;
   * else it opens beside the focused pane.
   */
  function show(ref: ObjectRef): NodeId | undefined {
    const m = jali.model();
    const open = m.paneOf(ref);
    if (open) return jali.actions.focus(open.id).pane;
    const source = jali.get().view.focused ?? m.panes[0]?.id;
    const id = source ? jali.actions.openBeside(source, ref).pane : undefined;
    if (id) jali.actions.focus(id);
    return id;
  }

  /**
   * Select a place everywhere: in the list it came from (`from`), on every map, and so in the place pane that
   * follows the map. With `open`, the place pane comes to the front (folded or behind a tab on a phone), or opens
   * beside the map if there is none. While the person compares (a place pane is kept), a new place opens a
   * following pane beside the kept one, as Jali does for a list.
   */
  function select(
    id: string,
    { from, open = false }: { from?: NodeId | undefined; open?: boolean } = {},
  ): NodeId | undefined {
    const ref = placeRef(id);
    const maps = mapsOf(jali.model());
    if (from && !maps.some((m) => m.id === from)) jali.actions.select(from, ref);
    for (const m of maps) jali.actions.select(m.id, ref);
    services.reveal.set({ id });
    const hub = maps[0];
    // No map on screen (a layout the person built): show the place as any detail.
    if (!hub) return open ? show(ref) : undefined;
    return placePaneOn(hub.id, ref, open);
  }

  /**
   * The place pane that follows the map `hub`, brought to the front with `open`. With none, one opens beside the map
   * when the person asked to see the place, or while they compare.
   */
  function placePaneOn(hub: NodeId, ref: ObjectRef, open: boolean): NodeId | undefined {
    const m = jali.model();
    const {
      following: [following],
      kept,
    } = placePanesOf(m, hub);
    if (following) {
      if (open && !m.isShown(following.id)) jali.actions.focus(following.id);
      return following.id;
    }
    if (!open && !kept.length) return undefined;
    // Opened beside the map for the person, who stays where they are unless they asked to see it.
    const opened = jali.actions.openBeside(hub, ref, { focus: false }).pane;
    if (open && opened) jali.actions.focus(opened);
    return opened;
  }

  /** No place selected: on every map, so no map keeps a place the others dropped. */
  function clear() {
    for (const m of mapsOf(jali.model())) jali.actions.select(m.id, null);
  }

  /**
   * Bring day `n` into view: the day pane showing it, else the following day of a list of days (the focused one
   * first), else a new pane.
   */
  function showDay(n: number): NodeId | undefined {
    const m = jali.model();
    const ref = dayRef(n);
    const exact = dayPaneOf(m, n);
    if (exact) return jali.actions.focus(exact.id).pane;
    const source = dayListOf(m, jali.get().view.focused);
    if (source) {
      jali.actions.select(source.id, ref);
      const follower = followerOf(jali.model(), source.id, KIND.day);
      if (follower) {
        // Shown at once rather than after the selection rests: the person asked for this day.
        jali.actions.openHere(follower.id, ref);
        return jali.actions.focus(follower.id).pane;
      }
    }
    return show(ref);
  }

  /**
   * Ask for a day: only the days in `city`, when a place can only go there, and not day `except`. `hint` says
   * something of each (by default its date, city and stops).
   */
  function askDay(
    title: string,
    onChoose: (n: number) => void,
    {
      except,
      city,
      hint = (d) => `${f.date(d.date)}, ${CITY[d.city].name}, ${d.stops.length} stops`,
    }: { except?: number | undefined; city?: CityId; hint?: (d: Day) => string } = {},
  ) {
    jali.dialogs.choose({
      title,
      items: services.plan.get().days.filter((d) => d.n !== except && (!city || d.city === city)),
      label: (d) => `Day ${d.n}: ${d.title}`,
      hint,
      placeholder: "Day or theme",
      onChoose: (d) => onChoose(d.n),
    });
  }

  /**
   * Ask for a place (type a name, an area or "food"), from those `only` lets through. Each says what it is, where,
   * and the day it is on.
   */
  function askPlace(
    title: string,
    onChoose: (p: Place) => void,
    {
      only = () => true,
      placeholder = "Place, area or kind",
      hint = (p) => `${CATEGORY_ONE[p.category]}, ${p.area}, ${CITY[p.city].name}`,
    }: { only?: (p: Place) => boolean; placeholder?: string; hint?: (p: Place) => string } = {},
  ) {
    jali.dialogs.choose({
      title,
      items: PLACES.filter(only),
      label: (p) => p.name,
      hint: (p) => {
        const on = dayWith(services.plan.get(), p.id);
        return `${hint(p)}${on ? `, Day ${on.n}` : ""}`;
      },
      placeholder,
      onChoose,
    });
  }

  /**
   * Offer a place to the plan, as it offers itself (trip/offer.ts): stay at a hotel; ask which day for a sight or a
   * meal, among those in its city other than the one it is on. An airport is the flight's.
   */
  function offer(p: Place) {
    const o = offerOf(services.plan.get(), p);
    if (o.kind === "stay") return services.changes.stayAt(p.id);
    if (o.kind === "none") return;
    askDay(
      `${o.kind === "move" ? "Move" : "Add"} ${p.name} to…`,
      (n) => services.changes.addToDay(p.id, n),
      { city: p.city, except: o.on?.n },
    );
  }

  return { select, clear, showDay, askDay, askPlace, offer };
}
