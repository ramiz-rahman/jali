/** "As underwriter · Switch to processor": the persona the review is made for (workspace/persona.ts), and a link to the other's. */
import { OTHER_PERSONA, PERSONA, personaHref } from "../workspace/persona";

export function PersonaSwitch() {
  return (
    <span className="item-role">
      As {PERSONA}
      <span aria-hidden>·</span>
      <a
        href={personaHref(OTHER_PERSONA)}
        // Read at the click: the address has moved on since this rendered (the item, the view, opened panes).
        onClick={(e) => {
          e.preventDefault();
          location.assign(personaHref(OTHER_PERSONA));
        }}
      >
        Switch to {OTHER_PERSONA}
      </a>
    </span>
  );
}
