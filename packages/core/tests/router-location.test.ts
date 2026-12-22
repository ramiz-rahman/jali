import { describe, expect, it, vi } from "vite-plus/test";
import { routerLocation } from "@jali/core/adapter";

function fakeRouter(initial = "") {
  let current = initial;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const fn of listeners) fn();
  };
  const router = {
    blockNext: false,
    search: () => current,
    href: () => `https://app.example/desk${current}`,
    navigate(next: string, _replace: boolean) {
      if (router.blockNext) {
        router.blockNext = false;
        return;
      }
      current = next;
      notify();
    },
    listen(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    visit(next: string) {
      current = next;
      notify();
    },
    ping: notify,
  };
  return router;
}

describe("routerLocation()", () => {
  it("skips Jali's own write and reports external navigations", () => {
    const router = fakeRouter("?a=1");
    const loc = routerLocation(router);
    const seen: string[] = [];
    const off = loc.subscribe(() => seen.push(loc.search()));

    loc.navigate("?a=2", "push");
    expect(seen).toEqual([]);
    expect(loc.href()).toBe("https://app.example/desk?a=2");

    // Unrelated router notification with same search is ignored.
    router.ping();
    expect(seen).toEqual([]);

    // External navigation (Back, Forward, link) is reported.
    router.visit("?a=3");
    expect(seen).toEqual(["?a=3"]);

    off();
    router.visit("?a=4");
    expect(seen).toEqual(["?a=3"]);
  });

  it("clears a blocked write so a later visit to the same address is not swallowed", () => {
    const router = fakeRouter("?a=1");
    const loc = routerLocation(router);
    const seen: string[] = [];
    loc.subscribe(() => seen.push(loc.search()));

    router.blockNext = true;
    loc.navigate("?a=2", "push");
    // User navigates elsewhere, then later visits ?a=2.
    router.visit("?a=3");
    router.visit("?a=2");
    expect(seen).toEqual(["?a=3", "?a=2"]);
  });
});

it("recognises a return to the address before the boot replace", () => {
  const router = fakeRouter();
  const loc = routerLocation(router);
  loc.navigate("?boot", "replace");
  const seen: string[] = [];
  loc.subscribe(() => seen.push(loc.search()));
  router.visit("");
  expect(seen).toEqual([""]);
});

it.each([true, false])("ignores paired asynchronous writes, coalesced=%s", (coalesced) => {
  const router = fakeRouter();
  const loc = routerLocation({ ...router, navigate() {} });
  const seen: string[] = [];
  loc.subscribe(() => seen.push(loc.search()));
  loc.navigate("?one", "replace");
  loc.navigate("?two", "push");
  if (!coalesced) router.visit("?one");
  router.visit("?two");
  router.visit("?one");
  expect(seen).toEqual(["?one"]);
});

describe("an instance made while its route is on the way", () => {
  /** What the router was asked for, and when: `navigate` in a render moves the router, which React refuses. */
  function counted(initial = "") {
    const router = fakeRouter(initial);
    const asked: string[] = [];
    const navigate = (next: string, replace: boolean) => {
      asked.push(`${replace ? "replace" : "push"} ${next}`);
      router.navigate(next, replace);
    };
    return { router, asked, loc: routerLocation({ ...router, navigate }) };
  }

  it("asks the router for nothing until the workspace starts, then for the latest", () => {
    const { asked, loc } = counted("?a=1");
    loc.navigate("?a=2", "replace");
    loc.navigate("?a=3", "push");
    expect(asked).toEqual([]);
    const heard = vi.fn();
    loc.subscribe(heard);
    expect(asked).toEqual(["replace ?a=3"]);
    expect(heard).not.toHaveBeenCalled();
  });

  it("lets a link followed meanwhile win over what waits", () => {
    const { router, asked, loc } = counted("?a=1");
    loc.subscribe(() => {})();
    // Hidden, as Next.js keeps a route people leave: another route has the address now.
    loc.navigate("?a=2", "push");
    router.visit("?a=9");
    loc.subscribe(() => {});
    expect(asked).toEqual([]);
    expect(loc.search()).toBe("?a=9");
  });
});
