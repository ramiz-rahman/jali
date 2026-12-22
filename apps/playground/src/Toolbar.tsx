import "@jali-examples/shared/ui/atoms/select.css";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectGroup,
  SelectLabel,
} from "@jali-examples/shared/ui/atoms/select";
import { version } from "./project";
import { exampleGroups } from "./samples";

const paths = {
  reset: "M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7",
  share:
    "M10 13.8a4.8 4.8 0 0 0 7 .2l3-3a4.95 4.95 0 0 0-7-7l-1.7 1.7M14 10.2a4.8 4.8 0 0 0-7-.2l-3 3a4.95 4.95 0 0 0 7 7l1.7-1.7",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  run: "M6 4v16l14-8z",
  guide: "M12 6c-3-2-7-2-10-1v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14",
  sun: "M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  desktop: "M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M12 17v4m-4 0h8",
  phone: "M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2M11 19h2",
  external: "M6 18 18 6M7 6h11v11",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

type Props = {
  example: string;
  dirty: boolean;
  reset: () => void;
  share: () => void;
  download: () => void;
  run?: (() => void) | undefined;
};

export function Toolbar({ example, dirty, reset, share, download, run }: Props) {
  return (
    <header>
      <div className="identity">
        <a className="brand" href="/" aria-label="Jali home">
          <span className="mark" />
          Jali
        </a>
        <h1>Playground</h1>
      </div>
      <Select
        value={example}
        onValueChange={(id) => {
          if (
            id !== example &&
            (!dirty || window.confirm("Discard edits and open another example?"))
          )
            location.assign("?example=" + encodeURIComponent(id));
        }}
      >
        <SelectTrigger aria-label="Example" className="picker">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="examples-menu" collisionPadding={10}>
          {exampleGroups.map(({ label, items }) => (
            <SelectGroup key={label}>
              <SelectLabel className="examples-label">{label}</SelectLabel>
              {items.map(({ id, name, icon: SymbolIcon }) => (
                <SelectItem key={id} value={id} data-example={id} textValue={name}>
                  <span className="example-name">
                    <SymbolIcon aria-hidden size={18} weight="duotone" />
                    <span>{name}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      <nav aria-label="Project">
        <button className="reset" onClick={reset}>
          <Icon name="reset" />
          Reset
        </button>
        <button onClick={share}>
          <Icon name="share" />
          Share
        </button>
        <button className={run ? "" : "primary"} onClick={download}>
          <Icon name="download" />
          Download ZIP
        </button>
        {run && (
          <button className="primary run" onClick={run}>
            <Icon name="run" />
            Run
          </button>
        )}
      </nav>
    </header>
  );
}

export function StatusBar({ guide, message }: { guide: string; message: string }) {
  return (
    <footer>
      <a href={guide}>
        <Icon name="guide" />
        Read the guide
      </a>
      <span className="version">Jali {version}</span>
      <span role="status">
        {message || "Edits restart the preview. Download to test history and storage."}
      </span>
      <a className="credit" href="/get-started/quickstart#fixed-panes-with-lite">
        <span className="mark" />
        Built with Jali Lite
        <Icon name="external" />
      </a>
    </footer>
  );
}
