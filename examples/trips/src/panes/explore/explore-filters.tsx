/** Explore's filters over its results: the search, the city, the category, near what and how far, the price, and the count. */
import type { RefObject } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { CITIES, CITY, type CityId } from "../../trip/cities";
import { CATEGORY_LABEL } from "../../trip/places";
import { Field } from "../../ui/molecules/field";
import { Segmented } from "../../ui/atoms/segmented";
import { inCity, NEAR, PRICES, WITHIN, type Filters } from "./filters";

const CATEGORIES = [
  { value: "all", label: "All" },
  { value: "stay", label: CATEGORY_LABEL.stay },
  { value: "food", label: CATEGORY_LABEL.food },
  { value: "sight", label: CATEGORY_LABEL.sight },
] as const;

/** What the distances are measured from, as the count says it. */
interface Near {
  at: { city: CityId };
  label: string;
}

export function ExploreFilters({
  filters,
  set,
  count,
  near,
  anchor,
  listRef,
}: {
  filters: Filters;
  set: (patch: Partial<Filters>) => void;
  /** How many places match. */
  count: number;
  near: Near | null;
  /** `near`, when it is in the city shown. */
  anchor: Near | null;
  /** The results, for ↓ from the search to the first. */
  listRef: RefObject<HTMLUListElement | null>;
}) {
  return (
    <div className="explore-filters">
      <label className="search-field">
        <MagnifyingGlassIcon size={16} aria-hidden />
        <span className="sr-only">Search by name or area</span>
        <input
          type="search"
          value={filters.text}
          placeholder="Name, area or kind"
          onChange={(e) => set({ text: e.target.value })}
          onKeyDown={(e) => {
            // Down from the field to the first result (focusing it moves the cursor there).
            if (e.key !== "ArrowDown") return;
            const first = listRef.current?.querySelector<HTMLElement>(".result-main");
            if (!first) return;
            e.preventDefault();
            first.focus();
          }}
        />
      </label>
      <Segmented
        label="City"
        value={filters.city}
        onChange={(city) => set(inCity(filters, city))}
        options={CITIES.map((c) => ({ value: c, label: CITY[c].name }))}
      />
      <Segmented
        label="Category"
        value={filters.category}
        onChange={(category) => set({ category })}
        options={CATEGORIES}
      />
      <div className="explore-row">
        <Field
          label="Near"
          value={filters.near}
          onChange={(near) => set({ near })}
          options={NEAR}
        />
        <Field
          label="Within"
          value={String(filters.within)}
          disabled={filters.near === "anywhere"}
          onChange={(within) => set({ within: Number(within) })}
          options={WITHIN[filters.city].map((w) => ({ value: String(w.value), label: w.label }))}
        />
        <Field
          label="Price"
          value={String(filters.maxPrice)}
          onChange={(maxPrice) => set({ maxPrice: Number(maxPrice) })}
          options={PRICES.map((p) => ({ value: String(p.value), label: p.label }))}
        />
      </div>
      <p className="explore-count muted" aria-live="polite">
        {count} {count === 1 ? "place" : "places"} in {CITY[filters.city].name}
        {anchor ? `, nearest ${anchor.label} first` : ""}
        {near && !anchor ? `; ${near.label} is in ${CITY[near.at.city].name}, so no distances` : ""}
      </p>
    </div>
  );
}
