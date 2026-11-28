import { describe, expect, it } from "vite-plus/test";
import { allowFor, personaIn } from "./persona";

describe("personas", () => {
  it("reads the persona from the address, an underwriter unless it says processor", () => {
    expect(personaIn("?role=processor")).toBe("processor");
    expect(personaIn("?role=underwriter")).toBe("underwriter");
    expect(personaIn("?page=loan-review&item=4")).toBe("underwriter");
  });

  it("lets a processor open no panes", () => {
    expect(allowFor("processor")).toEqual({ open: false });
    expect(allowFor("underwriter")).toEqual({});
  });
});
