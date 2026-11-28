/**
 * Loan review's two personas, a demo switch of the app's own: an underwriter investigates (links open beside, in
 * Split view), a processor looks without opening panes (`allow: { open: false }`: links open as a peek). The persona
 * comes from the address (`?role=processor`, `?role=underwriter`, default underwriter), read once as the app loads:
 * the switch in the header (shell/persona-switch.tsx) goes to the other persona's address, which loads the app again,
 * so the persona never changes in a page's life.
 *
 * Not the page's roles (roles.ts), which are its views.
 */
import type { Allow } from "jali-layout";

/** A persona, named as a sentence says it ("As underwriter"). */
export type Persona = "underwriter" | "processor";

/** The persona an address names. */
export const personaIn = (search: string): Persona =>
  new URLSearchParams(search).get("role") === "processor" ? "processor" : "underwriter";

/** The persona the app was loaded as. */
export const PERSONA = personaIn(typeof location === "undefined" ? "" : location.search);

/** The persona the switch goes to. */
export const OTHER_PERSONA: Persona = PERSONA === "processor" ? "underwriter" : "processor";

/** What the instance may do as `persona`: a processor opens no panes. */
export const allowFor = (persona: Persona): Allow =>
  persona === "processor" ? { open: false } : {};

/** The current address as `p`'s. */
export function personaHref(p: Persona): string {
  const url = new URL(location.href);
  url.searchParams.set("role", p);
  return url.href;
}
