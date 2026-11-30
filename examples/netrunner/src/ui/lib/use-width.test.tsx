/** useWidth on an ancestor's ref, mounted in the same commit as the ancestor: its ref is attached late, yet measured. */
import { act, useRef, type RefObject } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useWidth } from "./use-width";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Child({ body }: { body: RefObject<HTMLDivElement | null> }) {
  return <span>{useWidth(body)}</span>;
}

function Body() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      <Child body={ref} />
    </div>
  );
}

describe("useWidth", () => {
  it("measures an ancestor whose ref is attached after it mounts", () => {
    const observed: Element[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(640);
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(<Body />));
    expect(observed).toHaveLength(1);
    expect(host.textContent).toBe("640");
    act(() => root.unmount());
  });
});
