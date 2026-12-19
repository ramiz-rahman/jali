/**
 * Jali's default icons: Phosphor's, in the regular weight, copied into the package (default-paths.ts), so an app
 * never installs an icon library for them. A host's `<JaliRoot icons>` replaces any of them by name.
 */
import type { JaliIcon, JaliIconName, JaliIcons } from "./types";
import { defaultIconPaths, type DefaultIconSpec } from "./default-paths";

function svgIcon(name: JaliIconName, d: string, transform?: string): JaliIcon {
  const Icon: JaliIcon = ({ size = 16, className, "aria-hidden": hidden }) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      className={className}
      aria-hidden={hidden}
      data-jali-icon={name}
    >
      <path d={d} transform={transform} />
    </svg>
  );
  Icon.displayName = `JaliIcon(${name})`;
  return Icon;
}

function resolveSpec(spec: DefaultIconSpec): [string, string | undefined] {
  if (typeof spec === "string") return [spec, undefined];
  if (spec[1] === true) return [spec[0], "translate(256 0) scale(-1 1)"];
  const base = defaultIconPaths[spec[0]];
  const d = typeof base === "string" ? base : base[0];
  return [d, spec[1] ? `rotate(${spec[1]} 128 128)` : undefined];
}

/** Jali's icon for every name it draws. Not in `jali-layout`: `<JaliRoot icons>` takes just the names an app changes. */
export const defaultIcons = /* @__PURE__ */ Object.fromEntries(
  Object.entries(defaultIconPaths).map(([name, spec]) => {
    const [d, transform] = resolveSpec(spec);
    return [name, svgIcon(name as JaliIconName, d, transform)];
  }),
) as JaliIcons;
