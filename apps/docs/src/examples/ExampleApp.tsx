/**
 * The example apps, as parts the Examples pages arrange (src/docs/examples): the overview's grid of the six
 * (`<ExampleIndex />`) and the apps other people made (`<CommunityIndex />`), and on each app's own page its screenshot and the buttons that open it (`<ExampleShot>`),
 * the three things it shows, each a link into the app in that state (`<ExampleShows>`), what its data is
 * (`<ExampleData>`) and how to run it (`<ExampleRun>`), each under the page's own heading. The home page has the
 * showcase (`<ExampleShowcase />`). Rendered at build time; the Markdown copies get the same from ./markdown.ts.
 */
import {
  ArrowRightIcon,
  CheckIcon,
  ArrowUpRightIcon,
  GithubLogoIcon,
  LinkIcon,
  PauseIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { publicFile } from "../ui/lib/public-files";
import { withCode } from "../ui/lib/with-code";
import { COMMUNITY, EXAMPLES, appPage, appPath, appOf, demoPath, sourceUrl } from "./data";

function CopyDemo({ href, name }: { href: string; name: string }) {
  return (
    <button type="button" hidden className="example-copy" data-copy-demo={href}>
      <LinkIcon aria-hidden size={16} className="icon-idle" />
      <CheckIcon aria-hidden size={16} className="icon-done" />
      <span aria-live="polite">Copy link</span>
      <span className="visually-hidden"> to {name}</span>
    </button>
  );
}

/** One app in a grid: its pictures and name, which open it, what it is, and its links (the children). */
function Card({
  app,
  href,
  children,
}: {
  app: { id: string; name: string; summary: string };
  href: string;
  children: ReactNode;
}) {
  return (
    <li id={app.id}>
      <a className="example-card" href={href} aria-label={`Open ${app.name}`}>
        <span className="example-card-shot">
          <Screen id={app.id} size="laptop" alt="" />
          <Screen id={app.id} size="phone" alt="" />
        </span>
        <span className="example-card-name">
          {app.name}
          <ArrowUpRightIcon aria-hidden size={18} />
        </span>
      </a>
      <p className="example-card-text">{app.summary}</p>
      <div className="example-actions">{children}</div>
    </li>
  );
}

export function ExampleIndex() {
  return (
    <ul className="example-index" aria-label="The example apps">
      {EXAMPLES.map((app) => (
        <Card key={app.id} app={app} href={demoPath(app)}>
          <a href={appPage(app.id)} aria-label={`How it works in ${app.name}`}>
            How it works <ArrowRightIcon aria-hidden size={14} />
          </a>
          <CopyDemo href={demoPath(app)} name={app.name} />
        </Card>
      ))}
    </ul>
  );
}

/** Apps other people made with Jali, each opened on its maker's own site. */
export function CommunityIndex() {
  return (
    <ul className="example-index example-index-community" aria-label="Apps from the community">
      {COMMUNITY.map((app) => (
        <Card key={app.id} app={app} href={app.url}>
          <a href={app.maker.url}>By {app.maker.name}</a>
          <a href={app.source} aria-label={`Source of ${app.name}`}>
            <GithubLogoIcon aria-hidden size={16} />
            Source
          </a>
        </Card>
      ))}
    </ul>
  );
}

export function ExampleShot({ id }: { id: string }) {
  const app = appOf(id);
  const open = demoPath(app);
  return (
    <div className="example">
      <div className="example-actions">
        <a className="button button-primary" href={open}>
          Open {app.name}
          <ArrowUpRightIcon aria-hidden size={16} weight="bold" />
        </a>
        <a className="button button-quiet" href={sourceUrl(id)}>
          <GithubLogoIcon aria-hidden size={16} />
          Source
        </a>
        <CopyDemo href={open} name={app.name} />
      </div>
      <a className="example-shot" href={open} aria-label={`Open ${app.name}`}>
        <Screen id={id} size="laptop" alt="" />
      </a>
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

/** A frame's screen: the app's screenshot the shape of that screen, light and (where the app has one) dark. */
function Screen({ id, size, alt }: { id: string; size: keyof typeof SCREENS; alt: string }) {
  const opensDark = EXAMPLES.some((app) => app.id === id && app.opens === "dark");
  const file = (theme: "light" | "dark") =>
    `/media/examples/${id}-${theme}${size === "laptop" ? "" : `-${size}`}.webp`;
  const both = !opensDark && !!publicFile(file("dark"));
  const [width, height] = SCREENS[size];
  const img = (theme: "light" | "dark") => (
    <img
      className="device-screen"
      data-screen={size}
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
/** The screenshots' sizes (tooling/showcase-shots.mjs), each the shape of its frame's screen in devices.css. */
const SCREENS = { laptop: [1440, 900], phone: [390, 830] } as const;

/** A devices.css frame, in its own markup: the frame holding the screen, then the parts drawn around it. */
function Device({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <div className={`device ${kind}`}>
      <div className="device-frame">{children}</div>
      <div className="device-stripe" />
      <div className="device-header" />
      <div className="device-sensors" />
      <div className="device-btns" />
      <div className="device-power" />
    </div>
  );
}

/**
 * The home page's showcase: the six apps as tabs, and for the one chosen, what kind of app it is, the layout problem
 * that kind of app has, how Jali solves it and how the app restyles it, beside the app itself on a laptop and a phone
 * at the same moment. The page tool beside it (./showcase.client.ts) switches the tabs, and moves on to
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
              <h3 className="showcase-name">{app.name}</h3>
              <p className="showcase-summary">{app.summary}</p>
              <div className="showcase-block">
                <h4 className="showcase-heading">The problem</h4>
                <p className="showcase-body">{app.problem}</p>
              </div>
              <div className="showcase-block">
                <h4 className="showcase-heading">How Jali solves it</h4>
                <ul className="showcase-solves">
                  {app.shows.map((point) => (
                    <li key={point.title}>
                      <CheckIcon aria-hidden size={16} weight="bold" />
                      <a href={point.learn ?? appPage(app.id)}>{point.title}</a>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="showcase-block">
                <h4 className="showcase-heading">Design</h4>
                <p className="showcase-body">{app.restyled}</p>
              </div>
              <div className="showcase-actions">
                <a className="button button-primary" href={demoPath(app)}>
                  Open {app.name}
                  <ArrowRightIcon aria-hidden size={16} weight="bold" />
                </a>
                <a className="button button-quiet" href={appPage(app.id)}>
                  What it shows
                </a>
              </div>
            </div>
            {/* The laptop, and the phone in front of its right end. */}
            <div className="showcase-devices">
              <div className="showcase-stage">
                <div className="showcase-slot" data-slot="laptop">
                  <Device kind="device-macbook-pro">
                    <Screen id={app.id} size="laptop" alt={`${app.name} on a laptop`} />
                  </Device>
                </div>
                <div className="showcase-slot" data-slot="phone">
                  <Device kind="device-iphone-14-pro device-silver">
                    <Screen id={app.id} size="phone" alt={`${app.name} on a phone`} />
                  </Device>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
