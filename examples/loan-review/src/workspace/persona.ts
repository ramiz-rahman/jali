/**
 * Loan review's two personas, a demo switch of the app's own: an underwriter investigates (links open beside, in
 * Split view), a processor looks without opening panes (`allow: { open: false }`: links open as a peek). The persona
 * comes from the address (`?role=processor`, `?role=underwriter`, default underwriter), read once when the app makes
 * its instance (workspace/index.ts); the switch in the header (shell/persona-switch.tsx) goes to the other persona's address,
 * which makes the instance again.
 *
 * Not the page's roles (roles.ts), which are its views.
 */
import type { Allow } from "jali-layout";

/** A persona, named as a sentence says it ("As underwriter"). */
export type Persona = "underwriter" | "processor";

const personaIn = (search: string): Persona =>
  new URLSearchParams(search).get("role") === "processor" ? "processor" : "underwriter";

let current: Persona = "underwriter";

/** Reads the persona from the address, once, as the app makes its instance: what the instance may do as it. */
export function startPersona(
  search = typeof location === "undefined" ? "" : location.search,
): Allow {
  current = personaIn(search);
  return current === "processor" ? { open: false } : {};
}

/** The persona the instance was made for. */
export const persona = (): Persona => current;

/** The persona the switch goes to. */
export const otherPersona = (): Persona => (current === "processor" ? "underwriter" : "processor");

/** The current address as `p`'s. */
export function personaHref(p: Persona): string {
  const url = new URL(location.href);
  url.searchParams.set("role", p);
  return url.href;
}
