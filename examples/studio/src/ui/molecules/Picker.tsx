/**
 * A picker: a control that shows its value and opens a short list to choose another (the layout key on a narrow desk,
 * a segment's speaker). Not the browser's <select>: the list is a small device panel like Jali's menus, printed in
 * the app's own type, in both finishes.
 *
 * The control is a button (`aria-haspopup="listbox"`). Enter, Space or the arrows open the list; in it the arrows,
 * Home and End move, a typed letter jumps to the next option that starts with it, Enter or Space chooses, Escape or
 * Tab closes. A click outside closes it too. The list is drawn over everything (a portal, fixed), below the control
 * or above it when there is more room there, and focus goes back where it was before it opened: a click leaves no
 * focus on a key (Key.tsx), so Space goes on playing and pausing.
 */
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { keepFocus } from "../atoms/Key";
import { clamp } from "../lib/numbers";

export interface PickerOption {
  value: string;
  label: string;
}

export function Picker({
  value,
  options,
  onChange,
  label,
  className,
  children,
}: {
  value: string | undefined;
  options: readonly PickerOption[];
  onChange(value: string): void;
  /** What is chosen, for a screen reader: "Layout", "Who says this segment". */
  label: string;
  className?: string;
  /** The control's face. */
  children: ReactNode;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  // Until it is placed, the list is drawn clear (not hidden: a hidden element can't take focus).
  const unplaced: CSSProperties = { opacity: 0, pointerEvents: "none" };
  const [place, setPlace] = useState<CSSProperties>(unplaced);
  // -1 when the value is none of the options (a layout from a link, no preset).
  const chosen = options.findIndex((o) => o.value === value);

  const show = () => {
    back.current = document.activeElement;
    setAt(Math.max(0, chosen));
    setPlace(unplaced);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    const to = back.current;
    back.current = null;
    if (refocus && to instanceof HTMLElement && to.isConnected) to.focus({ preventScroll: true });
  };
  const choose = (i: number) => {
    const o = options[i];
    close();
    if (o && o.value !== value) onChange(o.value);
  };

  // Placed once it can be measured: below the control, or above it when there is more room above.
  useLayoutEffect(() => {
    if (!open || !button.current || !list.current) return;
    const b = button.current.getBoundingClientRect();
    const h = list.current.offsetHeight;
    const below = innerHeight - b.bottom - 8,
      above = b.top - 8;
    const up = h > below && above > below;
    const width = Math.max(b.width, list.current.offsetWidth);
    setPlace({
      left: clamp(b.left, 8, Math.max(8, innerWidth - width - 8)),
      minWidth: b.width,
      maxHeight: Math.max(120, up ? above : below),
      ...(up ? { bottom: innerHeight - b.top + 4 } : { top: b.bottom + 4 }),
    });
    list.current.focus({ preventScroll: true });
  }, [open]);

  // A click outside, a resize or a scroll elsewhere closes it, with focus left where the click put it.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) close(false);
    };
    const away = (e: Event) => {
      if (!(e.target instanceof Node && list.current?.contains(e.target))) close(false);
    };
    addEventListener("pointerdown", outside, true);
    addEventListener("resize", away);
    addEventListener("scroll", away, true);
    return () => {
      removeEventListener("pointerdown", outside, true);
      removeEventListener("resize", away);
      removeEventListener("scroll", away, true);
    };
  });

  // The active option stays in view.
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>(`[data-index="${at}"]`);
    if (!open || !box || !row) return;
    // The list alone scrolls (scrollIntoView would move the page round it too).
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight;
  }, [open, at]);

  const onButtonKey = (e: KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      show();
    }
  };
  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const move: Record<string, number> = {
      ArrowDown: Math.min(at + 1, last),
      ArrowUp: Math.max(at - 1, 0),
      Home: 0,
      End: last,
      PageDown: Math.min(at + 5, last),
      PageUp: Math.max(at - 5, 0),
    };
    if (e.key in move) setAt(move[e.key]!);
    else if (e.key === "Enter" || e.key === " ") choose(at);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      // Type-ahead: letters typed within a second make one prefix; the next option that starts with it.
      const now = performance.now();
      const text = (now - typed.current.at < 1000 ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text, at: now };
      const from = text.length > 1 ? at : at + 1;
      const order = options.map((_, k) => (from + k) % options.length);
      const hit = order.find((k) => options[k]!.label.toLowerCase().startsWith(text));
      if (hit !== undefined) setAt(hit);
    } else return;
    // Every key the list handles is its own: Space chooses here, it doesn't play (shell/keys.ts).
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className ? `picker ${className}` : "picker"}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={chosen >= 0 ? `${label}: ${options[chosen]!.label}` : label}
        onMouseDown={keepFocus}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        {children}
      </button>
      {open
        ? createPortal(
            <div
              ref={list}
              id={`${id}-list`}
              className="device picker-list"
              role="listbox"
              tabIndex={-1}
              aria-label={label}
              aria-activedescendant={`${id}-${at}`}
              style={place}
              onKeyDown={onListKey}
            >
              {options.map((o, i) => (
                <div
                  key={o.value}
                  id={`${id}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={i === chosen}
                  data-active={i === at ? "" : undefined}
                  className="picker-option"
                  onPointerMove={() => i !== at && setAt(i)}
                  onMouseDown={keepFocus}
                  onClick={() => choose(i)}
                >
                  {o.label}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
