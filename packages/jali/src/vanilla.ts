import {
  keepPaneFocus,
  paneDomId,
  storeOf,
  watchMeasure,
  type AnyJali,
  type PaneOf,
} from "@jali/core/adapter";

/** A small DOM renderer. Let the engine handle fitting, activation, history and keyboard commands.
 * Keep the content mounted when a pane folds so text, selection and scroll position survive. */
export function mountWorkspace(
  jali: AnyJali,
  desk: HTMLElement,
  tools: HTMLElement,
  render: (pane: PaneOf) => HTMLElement,
) {
  const store = storeOf(jali);
  const previous = store.dom.port;
  store.dom.use({ ...previous, inPane: (el) => desk.contains(el) });
  store.dom.attach(desk);
  const mounted = new Map<string, { frame: HTMLElement; button: HTMLButtonElement; key: string }>();
  function mount(id: string) {
    const frame = document.createElement("section");
    frame.id = paneDomId(store.dom.id, id);
    frame.tabIndex = -1;
    const activate = () => {
      if (jali.get().view.focused !== id) jali.actions.focus(id);
    };
    frame.addEventListener("focusin", activate);
    frame.onpointerdown = activate;
    const button = document.createElement("button");
    button.setAttribute("aria-controls", frame.id);
    button.onclick = () => {
      activate();
      frame.focus();
    };
    tools.append(button);
    desk.append(frame);
    const entry = { frame, button, key: "" };
    mounted.set(id, entry);
    return entry;
  }
  const entryFor = (id: string) => mounted.get(id) ?? mount(id);
  function paint(pane: PaneOf) {
    const entry = entryFor(pane.id);
    const { frame, button } = entry;
    const key = JSON.stringify(pane.ref);
    if (key !== entry.key) {
      frame.replaceChildren(render(pane));
      entry.key = key;
    }
    frame.setAttribute("aria-label", pane.title);
    frame.toggleAttribute("data-active", pane.focused);
    frame.hidden = !pane.box;
    if (pane.box) {
      const { x, y, width, height } = pane.box;
      Object.assign(frame.style, {
        left: x + "px",
        top: y + "px",
        width: width + "px",
        height: height + "px",
      });
    }
    button.textContent = pane.title;
    button.tabIndex = pane.focused ? 0 : -1;
    button.setAttribute("aria-pressed", String(pane.focused));
  }
  let focused = jali.get().view.focused;
  function update() {
    const model = jali.model();
    for (const [id, { frame, button }] of mounted)
      if (!model.pane(id)) {
        frame.remove();
        button.remove();
        mounted.delete(id);
      }
    model.panes.forEach(paint);
    model.panes.forEach(({ id }, i) => {
      const button = mounted.get(id)!.button;
      if (tools.children[i] !== button) tools.insertBefore(button, tools.children[i] ?? null);
    });
    const next = jali.get().view.focused;
    if (focused !== next) {
      focused = next;
      keepPaneFocus(store.dom, next);
    }
  }
  tools.onkeydown = (event) => {
    const { key } = event;
    if (key !== "ArrowRight" && key !== "ArrowLeft") return;
    event.preventDefault();
    const list = jali.model().panes;
    const index = list.findIndex((p) => p.focused);
    const id = list[(index + (key === "ArrowRight" ? 1 : -1) + list.length) % list.length]!.id;
    jali.actions.focus(id);
    mounted.get(id)?.button.focus();
  };
  const stop = jali.start();
  const unmeasure = watchMeasure(store, desk);
  const off = store.subscribe(update);
  update();
  return () => {
    off();
    unmeasure();
    stop();
    store.dom.attach(null);
    store.dom.use(previous);
    tools.onkeydown = null;
    tools.replaceChildren();
    desk.replaceChildren();
  };
}
