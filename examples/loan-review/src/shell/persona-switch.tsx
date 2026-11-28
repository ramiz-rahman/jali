/** "As underwriter · Switch to processor": the persona the review is made for (workspace/persona.ts), and a link to the other's. */
import { otherPersona, persona, personaHref } from "../workspace/persona";

export function PersonaSwitch() {
  const other = otherPersona();
  return (
    <span className="item-role">
      As {persona()}
      <span aria-hidden>·</span>
      <a
        href={personaHref(other)}
        // Read at the click: the address has moved on since this rendered (the item, the view, opened panes).
        onClick={(e) => {
          e.preventDefault();
          location.assign(personaHref(other));
        }}
      >
        Switch to {other}
      </a>
    </span>
  );
}
