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
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { keepFocus } from "../atoms/Key";
import { cx } from "../lib/cx";
import { listMoves } from "../lib/listbox";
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
  className?: string | undefined;
  /** The control's face. */
  children: ReactNode;
}) {
  const id = useId();
  const { button, list, open, at, setAt, chosen, place, show, close, choose, onListKey } =
    usePicker(options, value, onChange);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={cx("picker", className)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={chosen >= 0 ? `${label}: ${options[chosen]!.label}` : label}
        onMouseDown={keepFocus}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => opensList(e) && show()}
      >
        {children}
      </button>
      {open
        ? createPortal(
            <PickerList
              id={id}
              list={list}
              label={label}
              options={options}
              chosen={chosen}
              at={at}
              setAt={setAt}
              choose={choose}
              place={place}
              onKeyDown={onListKey}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/** The picker's state: whether the list is open, its active option, and what opens, closes and chooses. */
function usePicker(
  options: readonly PickerOption[],
  value: string | undefined,
  onChange: (value: string) => void,
) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  // -1 when the value is none of the options (a layout from a link, no preset).
  const chosen = options.findIndex((o) => o.value === value);
  const place = usePlacement(open, button, list);

  const show = () => {
    back.current = document.activeElement;
    setAt(Math.max(0, chosen));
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
  useDismiss(open, [button, list], () => close(false));
  useActiveInView(open, list, at);
  const onListKey = useListKeys(options, at, setAt, choose, close);
  return { button, list, open, at, setAt, chosen, place, show, close, choose, onListKey };
}

/** The open list, drawn over everything. */
function PickerList({
  id,
  list,
  label,
  options,
  chosen,
  at,
  setAt,
  choose,
  place,
  onKeyDown,
}: {
  id: string;
  list: RefObject<HTMLDivElement | null>;
  label: string;
  options: readonly PickerOption[];
  chosen: number;
  at: number;
  setAt(i: number): void;
  choose(i: number): void;
  place: CSSProperties;
  onKeyDown(e: KeyboardEvent): void;
}) {
  return (
    <div
      ref={list}
      id={`${id}-list`}
      className="device picker-list"
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={`${id}-${at}`}
      style={place}
      onKeyDown={onKeyDown}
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
    </div>
  );
}

/** Enter, Space or the arrows on the control open the list. */
function opensList(e: KeyboardEvent) {
  if (!["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) return false;
  e.preventDefault();
  return true;
}

// Until it is placed, the list is drawn clear (not hidden: a hidden element can't take focus).
const UNPLACED: CSSProperties = { opacity: 0, pointerEvents: "none" };

/** Where the open list goes, once it can be measured: below the control, or above it when there is more room above. */
function usePlacement(
  open: boolean,
  button: RefObject<HTMLButtonElement | null>,
  list: RefObject<HTMLDivElement | null>,
) {
  const [place, setPlace] = useState<CSSProperties>(UNPLACED);
  useLayoutEffect(() => {
    if (!open) return setPlace(UNPLACED);
    if (!button.current || !list.current) return;
    setPlace(placeBy(button.current.getBoundingClientRect(), list.current));
    list.current.focus({ preventScroll: true });
  }, [open, button, list]);
  return place;
}

function placeBy(b: DOMRect, list: HTMLElement): CSSProperties {
  const h = list.offsetHeight;
  const below = innerHeight - b.bottom - 8,
    above = b.top - 8;
  const up = h > below && above > below;
  const width = Math.max(b.width, list.offsetWidth);
  return {
    left: clamp(b.left, 8, Math.max(8, innerWidth - width - 8)),
    minWidth: b.width,
    maxHeight: Math.max(120, up ? above : below),
    ...(up ? { bottom: innerHeight - b.top + 4 } : { top: b.bottom + 4 }),
  };
}

/** A click outside, a resize or a scroll elsewhere closes it, with focus left where the click put it. */
function useDismiss(
  open: boolean,
  inside: readonly RefObject<HTMLElement | null>[],
  dismiss: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const within = (t: EventTarget | null) =>
      t instanceof Node && inside.some((r) => r.current?.contains(t));
    const outside = (e: PointerEvent) => !within(e.target) && dismiss();
    // The list itself scrolls; a scroll anywhere else moves the control from under it.
    const [, list] = inside;
    const away = (e: Event) =>
      !(e.target instanceof Node && list?.current?.contains(e.target)) && dismiss();
    addEventListener("pointerdown", outside, true);
    addEventListener("resize", away);
    addEventListener("scroll", away, true);
    return () => {
      removeEventListener("pointerdown", outside, true);
      removeEventListener("resize", away);
      removeEventListener("scroll", away, true);
    };
  });
}

/** The active option stays in view. The list alone scrolls (scrollIntoView would move the page round it too). */
function useActiveInView(open: boolean, list: RefObject<HTMLDivElement | null>, at: number) {
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>(`[data-index="${at}"]`);
    if (!open || !box || !row) return;
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight;
  }, [open, list, at]);
}

/** Where a key moves the active option, or undefined when it doesn't move it: a list box's moves, a page being five
 *  options (a short list). No J and K: letters type ahead here. */
function moved(key: string, at: number, last: number): number | undefined {
  const to = listMoves(at, last + 1, 5)[key];
  return to === undefined ? undefined : clamp(to, 0, last);
}

const isLetter = (e: KeyboardEvent) => e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey;

/** The list's keys: move, choose, close, and type-ahead. */
function useListKeys(
  options: readonly PickerOption[],
  at: number,
  setAt: (i: number) => void,
  choose: (i: number) => void,
  close: (refocus?: boolean) => void,
) {
  const typed = useRef({ text: "", at: 0 });
  return (e: KeyboardEvent) => {
    const to = moved(e.key, at, options.length - 1);
    if (to !== undefined) setAt(to);
    else if (e.key === "Enter" || e.key === " ") choose(at);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") {
      // Back on the button, Tab goes on from there (to the control after it, or with Shift before it): the list,
      // in <body>, is no place to go on from.
      close();
      e.stopPropagation();
      return;
    } else if (isLetter(e)) {
      const hit = typeAhead(options, at, typed.current, e.key);
      if (hit !== undefined) setAt(hit);
    } else return;
    // Every key the list handles is its own: Space chooses here, it doesn't play (shell/keys.ts).
    e.preventDefault();
    e.stopPropagation();
  };
}

/** Letters typed within a second make one prefix: the next option that starts with it. */
function typeAhead(
  options: readonly PickerOption[],
  at: number,
  typed: { text: string; at: number },
  key: string,
) {
  const now = performance.now();
  const text = (now - typed.at < 1000 ? typed.text : "") + key.toLowerCase();
  typed.text = text;
  typed.at = now;
  const from = text.length > 1 ? at : at + 1;
  const order = options.map((_, k) => (from + k) % options.length);
  return order.find((k) => options[k]!.label.toLowerCase().startsWith(text));
}
