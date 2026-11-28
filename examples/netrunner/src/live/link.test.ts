/** One measurement holds the link at a time: another doesn't start until it is free. */
import { vi } from "vitest";
import { request } from "./http";
import { freeLink, linkStore, takeLink } from "./link";
import { mlabStore, runMlab } from "./mlab";

vi.mock("./http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./http")>();
  return { ...actual, request: vi.fn(), socket: vi.fn() };
});

afterEach(() => {
  freeLink("connection");
  freeLink("mlab");
});

describe("the link", () => {
  it("is held by one measurement, and only its holder frees it", () => {
    expect(takeLink("connection")).toBe(true);
    expect(takeLink("mlab")).toBe(false);
    freeLink("mlab");
    expect(linkStore.get()).toBe("connection");
    freeLink("connection");
    expect(linkStore.get()).toBe(null);
  });

  it("keeps the M-Lab comparison from starting while the connection is measured", async () => {
    takeLink("connection");
    await runMlab(["ams"]);
    expect(mlabStore.get().status).toBe("idle");
    expect(request).not.toHaveBeenCalled();
  });
});
