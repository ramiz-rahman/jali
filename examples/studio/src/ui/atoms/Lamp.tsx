/**
 * A lamp: the small LED that marks a latched key, a live pane, unsaved work or a clipping meter. It is lit by what
 * holds it (a pressed key, `data-on` on its part), in parts.css, so it takes no props.
 */
export function Lamp() {
  return <span className="led" aria-hidden />;
}
