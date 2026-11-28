/** The trip as it ships: a week in Thailand, its days, hotels and budget, and the day numbers a link may name. */
import type { Plan } from "./plan";

export const DEFAULT_PLAN: Plan = {
  version: 2,
  name: "Thailand",
  budget: 1150,
  hotels: { bkk: "h-riverside", hkt: "h-kata" },
  days: [
    {
      n: 1,
      date: "2027-02-11",
      title: "Temples of the old city",
      city: "bkk",
      // A first draft, not yet in the best order: "Optimise order" has something to do.
      stops: [
        "wat-arun",
        "grand-palace",
        "f-khaomangai",
        "wat-pho",
        "museum-siam",
        "pak-khlong",
        "f-thatien",
      ],
    },
    {
      n: 2,
      date: "2027-02-12",
      title: "Chinatown, silk and the park",
      city: "bkk",
      stops: [
        "wat-traimit",
        "talat-noi",
        "f-coffee",
        "jim-thompson",
        "erawan",
        "lumphini",
        "yaowarat",
        "f-noodle",
      ],
    },
    {
      n: 3,
      date: "2027-02-13",
      title: "Markets and the Golden Mount",
      city: "bkk",
      stops: [
        "chatuchak",
        "f-coconut",
        "marble-temple",
        "golden-mount",
        "f-goldenmount",
        "giant-swing",
        "khao-san",
        "f-phraathit",
      ],
    },
    {
      n: 4,
      date: "2027-02-14",
      title: "Fly to Phuket",
      city: "hkt",
      from: "bkk",
      stops: ["karon-beach", "f-katagrill"],
    },
    {
      n: 5,
      date: "2027-02-15",
      title: "Old Town and the temples",
      city: "hkt",
      stops: [
        "old-town",
        "f-dimsum",
        "khao-rang",
        "f-rang",
        "wat-chalong",
        "big-buddha",
        "f-chalong",
      ],
    },
    {
      n: 6,
      date: "2027-02-16",
      title: "Beaches of the south",
      city: "hkt",
      stops: ["promthep", "kata-beach", "nai-harn", "f-fruit", "kata-view"],
    },
    {
      n: 7,
      date: "2027-02-17",
      title: "The north: a waterfall and quiet bays",
      city: "hkt",
      stops: [
        "bang-pae",
        "f-bangpae",
        "surin",
        "kamala",
        "f-surin",
        "patong",
        "bangla",
        "f-patong",
      ],
    },
  ],
  // Day 5 is already on a hired scooter; Day 7 still goes by taxi, and is over its allowance for it.
  modes: {
    "h-kata|old-town": "scooter",
    "f-dimsum|khao-rang": "scooter",
    "f-rang|wat-chalong": "scooter",
    "big-buddha|wat-chalong": "scooter",
    "big-buddha|f-chalong": "scooter",
    "f-chalong|h-kata": "scooter",
  },
};

/** How many days the trip has: a link or a stored cursor naming another (an older, shorter trip's) is not read. */
const DAY_COUNT = DEFAULT_PLAN.days.length;

/** A day's number from a link or storage: 1 to DAY_COUNT, else undefined. */
export function dayNumber(v: unknown): number | undefined {
  const n = Number(v);
  return typeof v !== "object" && Number.isInteger(n) && n >= 1 && n <= DAY_COUNT ? n : undefined;
}

/** What the map shows for the whole trip, rather than one day: 0, the day number no day has. */
export const WHOLE_TRIP = 0;

/** Whether a map's day is the whole trip, said rather than read from 0 being falsy. */
export const isWholeTrip = (day: number) => day === WHOLE_TRIP;
