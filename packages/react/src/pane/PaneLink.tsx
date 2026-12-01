import type { OpenBesideOptions, RefsOf, RegisteredJali } from "@jali/core";
import { useContext, type HTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { PaneContext } from "./context";
import { useJali } from "../state/hooks";

export interface PaneLinkProps extends Omit<HTMLAttributes<HTMLElement>, "onClick"> {
  /** The object to open (for example `order({ id: 42 })`). */
  to: RefsOf<RegisteredJali>;
  /** How to open `to`: `"beside"` (default), `"here"`, or `"peek"`. Outside a pane, acts on the focused pane. */
  target?: "beside" | "here" | "peek" | undefined;
  /** Options passed to `openBeside` when `target` is `"beside"`. */
  options?: OpenBesideOptions | undefined;
  /** When given, renders an `<a href={href}>` so Cmd/Ctrl-click and "Open in new tab" keep working; without it, renders a `<button type="button">`. */
  href?: string | undefined;
  disabled?: boolean | undefined;
  /** Called before Jali opens `to`. Call `event.preventDefault()` to stop Jali from opening it. */
  onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined;
  children?: ReactNode;
}

const isPlainClick = (e: MouseEvent) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * A link that opens `to` in Jali: beside the current pane by default (`openBeside`), in place (`target="here"`),
 * or in the peek sheet (`target="peek"`). Works inside any pane and anywhere else inside `<JaliRoot>`.
 */
export function PaneLink({
  to,
  target = "beside",
  options,
  href,
  disabled,
  onClick,
  children,
  ...rest
}: PaneLinkProps) {
  const jali = useJali();
  const pane = useContext(PaneContext);

  const open = () => {
    if (pane) {
      if (target === "here") pane.props.openHere(to);
      else if (target === "peek") pane.props.peek(to);
      else pane.props.openBeside(to, options);
      return;
    }
    const source = jali.get().view.focused ?? jali.model().panes[0]?.id;
    if (!source) return;
    if (target === "here") jali.actions.openHere(source, to);
    else if (target === "peek") jali.actions.peek(source, to);
    else jali.actions.openBeside(source, to, options);
  };

  const handleClick = (e: MouseEvent<HTMLElement>) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (href !== undefined) {
      if (!isPlainClick(e)) return;
      e.preventDefault();
    }
    open();
  };

  if (href !== undefined) {
    return (
      <a
        {...rest}
        href={disabled ? undefined : href}
        aria-disabled={disabled || undefined}
        data-jali-link=""
        onClick={handleClick}
      >
        {children}
      </a>
    );
  }

  return (
    <button {...rest} type="button" disabled={disabled} data-jali-link="" onClick={handleClick}>
      {children}
    </button>
  );
}
