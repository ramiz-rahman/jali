import { useEffect, useRef, useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react/dist/csr/CaretDown";
import { GearSixIcon } from "@phosphor-icons/react/dist/csr/GearSix";
import { LinkSimpleHorizontalIcon } from "@phosphor-icons/react/dist/csr/LinkSimpleHorizontal";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { SidebarSimpleIcon } from "@phosphor-icons/react/dist/csr/SidebarSimple";
import { SquaresFourIcon } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { IconButton, useJaliShortcut, useJali, useJaliState, PageBar } from "jali-layout/react";
import { useShellMode } from "./mode";
import { copyLink } from "jali-layout";
import { JaliLockup } from "./JaliLockup";
import type { AppChrome } from "./App";

/** The presets as toggle buttons: in the bar on desktop, in the Layouts menu below 768px. */
function PresetButtons({ onChoose }: { onChoose?: () => void }) {
  const presetId = useJaliState((s) => s.presetId);
  const { actions, presets } = useJali();
  return presets.map((p) => (
    <button
      key={p.id}
      className={`preset${presetId === p.id ? " is-active" : ""}`}
      aria-pressed={presetId === p.id}
      onClick={() => {
        actions.preset(p.id);
        onChoose?.();
      }}
    >
      {p.label}
    </button>
  ));
}

/** Below 768px the presets live behind one "Layouts" button (CSS swaps which of the two is shown). */
function LayoutsMenu() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open]);
  return (
    <div
      className="layouts"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          btn.current?.focus();
        }
      }}
    >
      <button
        ref={btn}
        className="layouts-btn"
        aria-expanded={open}
        aria-controls="layouts-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <SquaresFourIcon size={14} aria-hidden /> <span className="layouts-label">Layouts</span>{" "}
        <CaretDownIcon size={14} aria-hidden />
      </button>
      {open ? (
        <div id="layouts-menu" className="layouts-menu" role="group" aria-label="Layout presets">
          <PresetButtons
            onChoose={() => {
              setOpen(false);
              btn.current?.focus();
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Toggles the workspace's first declared dock (e.g. Data Studio's SQL Scratchpad). */
function DockToggle() {
  const store = useJali();
  const first = store.docks.list()[0];
  const id = first?.id;
  const [open, setOpen] = useState(() => !!first?.open);
  useEffect(() => {
    if (!id) return;
    setOpen(!!store.docks.get(id)?.open);
    return store.on("dock", (e) => {
      if (e.id === id) setOpen(e.open);
    });
  }, [store, id]);
  if (!id) return null;
  const label = id[0]!.toUpperCase() + id.slice(1);
  return (
    <IconButton
      onClick={() => store.docks.toggle(id)}
      label={`Toggle ${label} dock`}
      title={`${label} dock`}
      aria-pressed={open}
    >
      <SidebarSimpleIcon size={16} aria-hidden />
    </IconButton>
  );
}

export function TopBar({ name, itemNoun = "item", credit }: AppChrome) {
  const store = useJali();
  const paletteKeys = useJaliShortcut("palette.toggle");
  const mode = useShellMode();
  return (
    <header className="topbar" data-jali-chrome="">
      <div className="brand">
        <JaliLockup />
        <span className="brand-name">{name}</span>
        {credit ? (
          // Real data, credited as its licence asks, at every width.
          <a
            className="sample-note"
            href={credit.href}
            title={credit.long}
            target="_blank"
            rel="noreferrer"
          >
            Data: {credit.short}
          </a>
        ) : (
          // The people, shops and loans are generated: said at every width, so no one takes them for real.
          <span
            className="sample-note"
            title="Every person, business, order and loan here is made up"
          >
            Made-up data
          </span>
        )}
      </div>
      {mode.bar === "page" ? (
        <PageBar />
      ) : !store.presets.length ? null : (
        <>
          <nav className="presets" aria-label="Layout presets">
            <PresetButtons />
          </nav>
          <LayoutsMenu />
        </>
      )}
      <div className="topbar-right">
        <DockToggle />
        <IconButton
          onClick={() => void copyLink(store)}
          label={`Copy link to this ${mode.linkTo === "item" ? itemNoun : "layout"}`}
          title="Copy link"
        >
          <LinkSimpleHorizontalIcon size={16} aria-hidden />
        </IconButton>
        <IconButton onClick={() => store.dialogs.openSettings()} label="Settings">
          <GearSixIcon size={16} aria-hidden />
        </IconButton>
        <button
          className="kbd-btn"
          onClick={() => store.dialogs.openPalette()}
          // The name says the keys it shows (WCAG 2.5.3: what is seen is part of what is said).
          aria-label={`Commands ${paletteKeys}`.trim()}
        >
          {/* The keys, where there is a keyboard; a touch screen has none, so it shows what the palette does. */}
          <span className="kbd-label">{paletteKeys}</span>
          <MagnifyingGlassIcon className="kbd-touch" size={16} aria-hidden />
        </button>
      </div>
    </header>
  );
}
