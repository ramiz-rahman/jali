/**
 * The example apps, as parts the Examples pages arrange (src/docs/examples): the overview's grid of the six
 * (`<ExampleIndex />`), and on each app's own page its screenshot and the buttons that open it (`<ExampleShot>`),
 * the three things it shows, each a link into the app in that state (`<ExampleShows>`), what its data is
 * (`<ExampleData>`) and how to run it (`<ExampleRun>`), each under the page's own heading. The home page has the
 * showcase (`<ExampleShowcase />`). Rendered at build time; the Markdown copies get the same from ./markdown.ts.
 */
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  GithubLogoIcon,
  PauseIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { publicFile } from "../ui/lib/public-files";
import { withCode } from "../ui/lib/with-code";
import { EXAMPLES, appPage, appPath, appOf, sourceUrl } from "./data";

const shot = (id: string, theme: "light" | "dark") => `/media/examples/${id}-${theme}.webp`;

/** The app's screenshot, in the site's theme where it has both, as an image. */
function Shot({ id, alt }: { id: string; alt: string }) {
  const app = appOf(id);
  const both = app.opens !== "dark" && !!publicFile(shot(id, "dark"));
  return (
    <>
      <img
        src={shot(id, "light")}
        alt={alt}
        width={1440}
        height={900}
        loading="lazy"
        decoding="async"
        data-shot={both ? "light" : undefined}
      />
      {both ? (
        <img
          src={shot(id, "dark")}
          alt={alt}
          width={1440}
          height={900}
          loading="lazy"
          decoding="async"
          data-shot="dark"
        />
      ) : null}
    </>
  );
}

/** The six apps, for the overview: a picture, the name and one line each, linking to the app's page. */
export function ExampleIndex() {
  return (
    <ul className="example-index" aria-label="The example apps">
      {EXAMPLES.map((app) => (
        // The old one-page Examples addressed each app by its id (/examples#trips): those links land here.
        <li key={app.id} id={app.id}>
          <a className="example-card" href={appPage(app.id)}>
            <span className="example-card-shot">
              <Shot id={app.id} alt="" />
            </span>
            <span className="example-card-name">
              {app.name}
              <ArrowRightIcon aria-hidden size={15} />
            </span>
            <span className="example-card-text">{app.summary}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The app's screenshot, which opens it, with Open and Source under it. */
export function ExampleShot({ id }: { id: string }) {
  const app = appOf(id);
  const open = appPath(id, app.shows[0].link);
  return (
    <div className="example">
      <a className="example-shot" href={open} aria-label={`Open ${app.name}`}>
        <Shot id={id} alt="" />
      </a>
      <div className="example-actions">
        <a className="button button-primary" href={open}>
          Open {app.name}
          <ArrowRightIcon aria-hidden size={16} weight="bold" />
        </a>
        <a className="button button-quiet" href={sourceUrl(id)}>
          <GithubLogoIcon aria-hidden size={16} />
          Source
        </a>
      </div>
    </div>
  );
}

/** Three things the app shows about Jali, each a link that opens the app in the state that shows it. */
export function ExampleShows({ id }: { id: string }) {
  const app = appOf(id);
  return (
    <ol className="example-shows" aria-label={`What ${app.name} shows`}>
      {app.shows.map((s) => (
        <li key={s.title}>
          <a className="example-show-title" href={appPath(id, s.link)}>
            {s.title}
            <ArrowUpRightIcon aria-hidden size={14} />
          </a>
          <span className="example-show-text">
            {withCode(s.text)}
            {s.learn ? (
              <>
                {" "}
                <a href={s.learn}>How it works</a>
              </>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Where the app's data comes from: what is real and what is made up. */
export function ExampleData({ id }: { id: string }) {
  return <p>{appOf(id).data}</p>;
}

/** The command that runs the app locally, and its address. */
export function ExampleRun({ id }: { id: string }) {
  const app = appOf(id);
  return (
    <p>
      Run <code className="inline-code">pnpm {id}</code> at the repository&apos;s root, then open{" "}
      <a href={`http://localhost:${app.port}`}>localhost:{app.port}</a>.
    </p>
  );
}

/** A device's screenshot of the app: the tablet's or the phone's, in the site's theme where the app has both. */
function DeviceShot({ id, size, alt }: { id: string; size: "tablet" | "phone"; alt: string }) {
  const app = appOf(id);
  const file = (theme: "light" | "dark") => `/media/examples/${id}-${theme}-${size}.webp`;
  const both = app.opens !== "dark" && !!publicFile(file("dark"));
  const [width, height] = size === "tablet" ? [820, 1180] : [390, 844];
  const img = (theme: "light" | "dark") => (
    <img
      src={file(theme)}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      data-shot={both ? theme : undefined}
    />
  );
  return (
    <>
      {img("light")}
      {both ? img("dark") : null}
    </>
  );
}

/**
 * The home page's showcase: the six apps as tabs, and for the one chosen, what kind of app it is, the layout problem
 * that kind of app has, how Jali solves it and how the app restyles it, beside the app itself on a desktop, a tablet
 * and a phone at the same moment. The page tool beside it (./showcase.client.ts) switches the tabs, and moves on to
 * the next app every few seconds until the reader takes over.
 */
export function ExampleShowcase() {
  return (
    <div className="showcase" data-showcase>
      <div className="showcase-bar">
        <div className="showcase-tabs tab-strip" role="tablist" aria-label="Example apps">
          {EXAMPLES.map((app, i) => (
            <button
              key={app.id}
              type="button"
              role="tab"
              className="tab"
              id={`showcase-tab-${app.id}`}
              aria-selected={i === 0}
              aria-controls={`showcase-${app.id}`}
              tabIndex={i === 0 ? 0 : -1}
            >
              {app.name}
            </button>
          ))}
        </div>
        {/* Shown by the page tool only while the apps advance on their own. */}
        <button type="button" className="showcase-play" data-showcase-play hidden>
          <PauseIcon aria-hidden size={13} weight="fill" data-when="on" />
          <PlayIcon aria-hidden size={13} weight="fill" data-when="off" />
          <span data-when="on">Pause</span>
          <span data-when="off">Play</span>
        </button>
      </div>
      {EXAMPLES.map((app, i) => {
        const open = appPath(app.id, app.shows[0].link);
        return (
          <div
            key={app.id}
            id={`showcase-${app.id}`}
            className="showcase-panel"
            role="tabpanel"
            aria-labelledby={`showcase-tab-${app.id}`}
            hidden={i !== 0}
          >
            <div className="showcase-text">
              <p className="showcase-category">{app.category}</p>
              <p className="showcase-summary">{app.summary}</p>
              <h3 className="showcase-heading">The problem</h3>
              <p className="showcase-body">{app.problem}</p>
              <h3 className="showcase-heading">How Jali solves it</h3>
              <ul className="showcase-solves">
                {app.solves.map((point, j) => (
                  <li key={j}>
                    <a href={app.shows[j]?.learn ?? appPage(app.id)}>{point}</a>
                  </li>
                ))}
              </ul>
              <h3 className="showcase-heading">Restyled</h3>
              <p className="showcase-body">{app.restyled}</p>
              <div className="showcase-actions">
                <a className="button button-primary" href={open}>
                  Open {app.name}
                  <ArrowRightIcon aria-hidden size={16} weight="bold" />
                </a>
                <a className="button button-quiet" href={appPage(app.id)}>
                  What it shows
                </a>
              </div>
            </div>
            <div className="showcase-devices">
              {/* The link is the screen alone, named by its picture: the address above it is the window's. */}
              <span className="device device-desktop">
                <span className="device-bar" aria-hidden>
                  jali.ramizrahman.com{appPath(app.id)}
                </span>
                <a className="device-screen" href={open}>
                  <Shot id={app.id} alt={`Open ${app.name}`} />
                </a>
              </span>
              <span className="device device-tablet">
                <span className="device-screen">
                  <DeviceShot id={app.id} size="tablet" alt={`${app.name} on a tablet`} />
                </span>
              </span>
              <span className="device device-phone">
                <span className="device-screen">
                  <DeviceShot id={app.id} size="phone" alt={`${app.name} on a phone`} />
                </span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
