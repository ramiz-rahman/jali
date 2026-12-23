/**
 * The app's top bar, inside <JaliRoot>: one slab in four groups of one height (identity, layouts, the player, tools).
 * Inside a group the keys meet at hairline seams in one bezel; between groups, a wider gutter. Every key has the same
 * face: glyph in the middle, legend centred under it at one baseline, lamp in the top right corner. It gives way as
 * the window narrows (useFit.ts).
 *
 * Marked `data-jali-chrome`, so Jali leaves keyboard focus here after a layout change.
 */
import { useEffect, useState } from "react";
import {
  ArrowCounterClockwiseIcon,
  CheckIcon,
  CommandIcon,
  LinkSimpleIcon,
  MoonIcon,
  SunIcon,
} from "@phosphor-icons/react";
import { copyLink, keyHint } from "jali-layout";
import { useJali, useJaliShortcut, useJaliState, useJaliTheme } from "jali-layout/react";
import { useServices } from "../services";
import { PlanGlyph, StudioMark } from "../ui/atoms/glyphs";
import { FaceKey } from "../ui/molecules/FaceKey";
import { Picker } from "../ui/molecules/Picker";
import { planOf } from "./layoutPlans";
import { Transport } from "./Transport";
import { useFit } from "./useFit";

export function TopBar() {
  const slab = useFit();
  return (
    <header className="topbar" data-jali-chrome="">
      <div ref={slab} className="slab">
        {/* The identity, engraved straight into the slab. */}
        <a
          className="zone zone-id badge"
          href="./"
          aria-label="Studio, a Jali example: back to the Edit layout"
        >
          <StudioMark />
          <span className="badge-name">studio</span>
        </a>
        <Layouts />
        <Transport />
        <Tools />
      </div>
    </header>
  );
}

/** The layouts (Jali's presets) as a row of keys; narrower, one key that opens a menu. */
function Layouts() {
  const jali = useJali();
  const current = useJaliState((s) => s.presetId);
  const presets = jali.presets;
  const currentLabel = presets.find((p) => p.id === current)?.label ?? "";
  return (
    <div className="zone zone-layouts">
      <nav className="pocket group-layouts" aria-label="Layouts">
        {presets.map((p) => (
          <FaceKey
            key={p.id}
            className="layout-key"
            latched={p.id === current}
            glyph={<PlanGlyph rects={planOf(p.id)} />}
            legend={p.label.toLowerCase()}
            onClick={() => jali.actions.preset(p.id)}
          />
        ))}
        {/* Narrower: the four become one key that opens a picker of them. It needs no lamp: it always shows the
            layout in use. */}
        <Picker
          className="key face layout-menu"
          label="Layout"
          value={current}
          options={presets.map((p) => ({ value: p.id, label: p.label }))}
          onChange={(id) => jali.actions.preset(id)}
        >
          <PlanGlyph rects={planOf(current)} />
          <span className="face-legend" aria-hidden>
            {currentLabel.toLowerCase()} ▾
          </span>
        </Picker>
      </nav>
    </div>
  );
}

/** Reset the layout, copy its link, switch the theme, open ⌘K. */
function Tools() {
  const jali = useJali();
  const { layouts } = useServices();
  const palette = useJaliShortcut("palette.toggle") || keyHint("Mod+K");
  return (
    <div className="zone zone-tools">
      <div className="pocket group-tools" role="group" aria-label="Tools">
        <FaceKey
          className="tool-reset"
          aria-label="Reset this layout to its design"
          title="Reset this layout to its design"
          glyph={glyph(ArrowCounterClockwiseIcon)}
          legend="reset"
          onClick={() => void layouts.reset(jali)}
        />
        <LinkKey />
        <ThemeKey />
        <FaceKey
          aria-label={`${palette}: commands`}
          title={`Commands ${palette}`}
          glyph={glyph(CommandIcon)}
          legend={palette}
          onClick={() => jali.dialogs.openPalette()}
        />
      </div>
    </div>
  );
}

const glyph = (Icon: typeof SunIcon) => <Icon size={22} aria-hidden className="face-glyph" />;

/** The link key says "copied" for a moment once the link is on the clipboard (Jali reads it out as well). */
function LinkKey() {
  const jali = useJali();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <FaceKey
      className="tool-link"
      aria-label="Copy a link to this layout"
      title="Copy a link to this layout"
      glyph={glyph(copied ? CheckIcon : LinkSimpleIcon)}
      legend={copied ? "copied" : "link"}
      onClick={() => void copyLink(jali).then((ok) => ok && setCopied(true))}
    />
  );
}

function ThemeKey() {
  const jali = useJali();
  const theme = useJaliTheme();
  const other = theme === "dark" ? "light" : "dark";
  return (
    <FaceKey
      aria-label={`Use the ${other} theme`}
      title={`${other === "light" ? "Light" : "Dark"} theme`}
      glyph={glyph(theme === "dark" ? SunIcon : MoonIcon)}
      legend={other}
      onClick={() => jali.actions.changeSettings({ theme: other })}
    />
  );
}
