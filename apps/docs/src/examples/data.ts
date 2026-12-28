/**
 * The example apps, in one place: what each is, how to run it, and three things it shows about Jali, each a link
 * into the hosted app (jali.ramizrahman.com/apps/<id>/) in the state that shows it. The Examples pages draw from
 * this (src/docs/examples, one per app), so do their Markdown copies, and the public site's check opens every link
 * (e2e/site/showcase.spec.ts). The apps themselves are built by tooling/build-site.mjs, whose HOSTED list must match.
 */
import { REPO_BRANCH, REPO_URL } from "../site/config.ts";

interface Shows {
  /** What it shows, as a short phrase ("A list and the detail that follows it"). */
  title: string;
  /** One or two sentences: what to do, and what Jali does. */
  text: string;
  /** The app's address for it, after /apps/<id>/: a preset, or a curated page's item and view. */
  link: string;
  /** A guide or Learn page about it. */
  learn?: string;
}

interface ExampleApp {
  /** Its folder in examples/, and its path on the site (/apps/<id>/). */
  id: string;
  name: string;
  /** One sentence: what the app is. */
  summary: string;
  /** Its dev server's port. */
  port: number;
  /** Where its data comes from, in a sentence: the reader should know what is real and what is made up. */
  data: string;
  /** Three things it shows about Jali. */
  shows: [Shows, Shows, Shows];
  /** The kind of app it stands for, as the home page's showcase heads it ("Trading & market data"). */
  category: string;
  /** The layout problem that kind of app has, in two sentences. */
  problem: string;
  /** How its look departs from Jali's default, in one line: its type, its components, the tokens it sets. */
  restyled: string;
  /** "dark" when the app opens dark whatever the system says: it has one screenshot, not one per theme. */
  opens?: "dark";
  /**
   * Where the screenshots are taken, when not at the first of `shows` (tooling/showcase-shots.mjs): another of its
   * links, and the tab chosen on the phone, where the panes fold into tabs and the first may not be the one to show.
   */
  shot?: { link?: string; phoneTab?: string };
}

export const EXAMPLES: ExampleApp[] = [
  {
    id: "data-studio",
    name: "Data Studio",
    summary: "Pick a launch to see its rocket and mission details update together.",
    port: 5300,
    category: "Data exploration",
    problem:
      "Following a lead through a database means keeping a record beside the data it links to, with your query still open. A different question calls for a different arrangement.",
    restyled:
      "Jali's own theme, as it ships. The other examples show how far you can take the same frames and tabs.",
    data: "Every orbital launch attempt since Sputnik, the satellites they carried, and the rockets, launch sites and organisations behind them: real data from Jonathan McDowell's GCAT (CC BY 4.0), running in the browser (PGlite), with no backend.",
    shows: [
      {
        title: "Pick a launch, follow its rocket",
        text: "Move through the launches with J and K. The launch beside the list follows, and its rocket follows the launch.",
        link: "?preset=launch-chain",
        learn: "/learn/following",
      },
      {
        title: "SQL drafts stay with their pane",
        text: "Edit the SQL. The draft is pane state, an edit that hasn't run is unsaved work, and ⌘K gains Run query and Chart this result.",
        link: "?preset=query-chart",
        learn: "/guides/unsaved-work-and-pane-state",
      },
      {
        title: "Ten panes fold into tabs",
        text: "Narrow the window. Panes fold into tabs one at a time rather than squeeze, and come back as it widens.",
        link: "?preset=stress-10",
        learn: "/learn/fitting",
      },
    ],
  },
  {
    id: "loan-review",
    name: "Loan review",
    summary: "Switch to Split view to show borrower and property details side by side.",
    port: 5350,
    category: "Lending & underwriting",
    problem:
      "Each application needs the same views, but underwriters arrange them differently. Sending a colleague a link should open the right case while keeping their preferred layout.",
    restyled:
      "White cards on a light grey frame give each part of the application its own space. Blue points to the next action; amber marks what needs a decision.",
    data: "A made-up US home lender's borrowers, properties, mortgages and applications, in a database that runs in the browser (PGlite), with no backend. Rates and limits follow the US market of November 2026, and the applicants' photos are AI-generated, of people who don't exist.",
    shows: [
      {
        title: "A page for each application",
        text: "The queue, the application's header and its views as tabs. Switch to Split view to see the views side by side, then rearrange them.",
        link: "?page=loan-review&item=4&tab=overview",
        learn: "/learn/curated-pages",
      },
      {
        title: "Share cases, keep your own layout",
        text: "This link names the application and the view. Single or Split view, and how the panes are arranged, stay the reader's own.",
        link: "?page=loan-review&item=7&tab=borrower",
        learn: "/learn/opening-and-linking",
      },
      {
        title: "Control what processors can open",
        text: "The processor's links open as a peek, never beside: `allow: { open: false }`. Switch persona in the header.",
        link: "?page=loan-review&item=4&tab=borrower&role=processor",
        learn: "/guides/pane-kinds#choose-what-people-can-do-with-panes",
      },
    ],
  },
  {
    id: "markets",
    name: "Markets",
    summary: "Choose a stock and watch the chart, quotes and trades follow your selection.",
    port: 5320,
    opens: "dark",
    category: "Trading & market data",
    problem:
      "Choose another instrument and the chart, order book, trades and news all need to follow. They belong together, even when the window can't show them all at once.",
    restyled:
      "The dark trading desk keeps plenty of market data in view. Arrows reinforce colour so you can read the direction of a move, while flashing prices draw attention to the latest tick.",
    data: "Crypto prices stream live from Kraken's public API. Everything else runs on a simulated market: every company, ticker and price outside crypto is made up.",
    shows: [
      {
        title: "Panes follow the watchlist",
        text: "Move through the watchlist with J and K. The chart, quote, order book, trades and news all follow it, each in its own way.",
        link: "?preset=equities",
        learn: "/learn/following",
      },
      {
        title: "Keep one chart, follow with another",
        text: "One chart is kept, the other follows the watchlist. Press Following on any pane to keep what it shows.",
        link: "?preset=compare",
        learn: "/learn/following",
      },
      {
        title: "Hidden panes stop streaming",
        text: "The Crypto desk's panes are live. Fold one into a tab and it stops its subscription; show it again and it picks up.",
        link: "?preset=crypto",
        learn: "/guides/pane-kinds",
      },
    ],
  },
  {
    id: "studio",
    name: "Studio",
    summary: "Play a recording and follow each word in the transcript as the timeline moves.",
    port: 5330,
    category: "Audio editing",
    problem:
      "When you're editing a recording, the words and their position on the timeline need to agree. As playback moves, every pane has to stay with it.",
    restyled:
      "Studio borrows the feel of vintage audio gear and brings it up to date. Aluminium faceplates give each pane the presence of a separate device, while latching keys make it clear which controls are engaged.",
    data: "Three real recordings: radio traffic from the Apollo 11 landing, a song from its multitrack masters, and a dinner-party conversation from a research corpus.",
    shows: [
      {
        title: "One playhead for every pane",
        text: "Press Space to play. The transcript lights each word as it is spoken; the timeline, library and markers follow the same playhead.",
        link: "?preset=edit",
        learn: "/learn/following",
      },
      {
        title: "Carry transcript drafts between layouts",
        text: "Press E on a segment to correct it. Mix has no transcript, so choosing it asks first; Review takes the transcript and its draft along.",
        link: "?preset=review",
        learn: "/guides/unsaved-work-and-pane-state",
      },
      {
        title: "Hold one segment, follow another",
        text: "One segment is kept, the other follows the transcript's selection: two moments of the landing, read against each other.",
        link: "?preset=compare",
        learn: "/learn/following",
      },
    ],
  },
  {
    id: "trips",
    name: "Trips",
    summary: "Pick a pin in Thailand to see the place and its day in the itinerary.",
    port: 5340,
    category: "Trip planning",
    problem:
      "You need a large map to judge where to go and how much travel fits into a day. The itinerary and budget still need room, and seven days won't fit across a laptop.",
    restyled:
      "Like a travel guide beside an open map, Trips gives each place a photo before the details. Warm coral accents carry through the interface, with the map at the centre.",
    data: "Real sights, beaches and airports at their real places. Every hotel, restaurant and price is made up, and says so.",
    shows: [
      {
        title: "A map the other panes follow",
        text: "Pick a pin: the place pane and the day both show it. Move through the days with J and K, and the map frames each one.",
        link: "?preset=plan",
        learn: "/learn/following",
      },
      {
        title: "The whole week, scrolling sideways",
        text: "The whole week, every day at a comfortable width, in a row that scrolls instead of folding. Drag a stop from one day to another.",
        link: "?preset=days",
        learn: "/guides/layouts#rows-that-scroll-sideways",
      },
      {
        title: "Keep one hotel, compare another",
        text: "Two hotels side by side. The left one is kept; pick another and the right one shows it, read against the kept one.",
        link: "?preset=stay",
        learn: "/learn/following",
      },
    ],
  },
  {
    id: "netrunner",
    name: "Netrunner",
    summary: "Select a packet to trace the same data through its layers and raw bytes.",
    port: 5360,
    opens: "dark",
    // The packet lab, four panes on one packet, and its bytes on the phone: the app at its most itself.
    shot: { link: "?preset=lab", phoneTab: "Bytes" },
    category: "Networking lab & course",
    problem:
      "A packet's bytes mean more when you can see its layers and where it sits in the conversation. A lesson needs those same views beside it, showing the packet being discussed.",
    restyled:
      "CyberSpec's cut-corner controls give the lab the feel of a fictional hacker terminal. Colour has a practical role here, marking which layer each byte belongs to as you work through a packet.",
    data: "Bundled captures are generated, and say so. Your own .pcap files are read in the tab and never uploaded. Live measurements come from public endpoints, each named.",
    shows: [
      {
        title: "Each lesson step drives the tools",
        text: "Step through a lesson: each step selects a packet, a probe or a scan, and the tools beside it follow. Following, two deep.",
        link: "?preset=course",
        learn: "/learn/following",
      },
      {
        title: "One packet, four views",
        text: "Pick a packet: the dissection, the bytes, the layers and the sequence diagram each show it their own way.",
        link: "?preset=lab",
        learn: "/learn/following",
      },
      {
        title: "Jali inside CyberSpec's components",
        text: "Built with CyberSpec's components, with Jali's frames, tabs and ⌘K set from CyberSpec's tokens.",
        link: "?preset=connection",
        learn: "/guides/theming",
      },
    ],
  },
];

/** An app someone else made with Jali, on their own site: the Examples page links to it and says who made it. */
interface CommunityApp {
  /** Its screenshots' name (public/media/examples, tooling/showcase-shots.mjs). */
  id: string;
  name: string;
  /** One sentence: what to do in it, and what follows. */
  summary: string;
  /** Where it runs. */
  url: string;
  source: string;
  maker: { name: string; url: string };
}

export const COMMUNITY: CommunityApp[] = [
  {
    id: "margin",
    name: "Margin",
    summary: "Review a pull request: pick a file, and its diff and comment thread follow.",
    url: "https://sazin23.github.io/pr-review-workspace/",
    source: "https://github.com/sazin23/pr-review-workspace",
    maker: { name: "Sazin Noor", url: "https://github.com/sazin23" },
  },
];

/** An app's path on the site, with an address after it when given. */
export const appPath = (id: string, link = "") => `/apps/${id}/${link}`;

/** The app with this id; an unknown id is an error in the page that names it. */
export function appOf(id: string): ExampleApp {
  const app = EXAMPLES.find((a) => a.id === id);
  if (!app) throw new Error(`<ExampleApp id="${id}">: no such example in src/examples/data.ts`);
  return app;
}

/** Open the layout pictured in the gallery, including when it differs from the first lesson. */
export const demoPath = (app: ExampleApp) => appPath(app.id, app.shot?.link ?? app.shows[0].link);

/** The app's own page on this site: /examples/<id>. */
export const appPage = (id: string) => `/examples/${id}`;

export const sourceUrl = (id: string) => `${REPO_URL}/tree/${REPO_BRANCH}/examples/${id}`;
