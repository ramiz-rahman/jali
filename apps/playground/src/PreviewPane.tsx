import { useEffect, useState } from "react";
import { Icon } from "./Toolbar";

// The sandbox has an opaque origin. Only send the non-sensitive colour preference.
function applyTheme(frame: HTMLIFrameElement | null, dark: boolean) {
  frame?.contentWindow?.postMessage(dark ? "jali:dark" : "jali:light", "*");
}

export function Preview({ html, revision }: { html: string; revision: number }) {
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [phone, setPhone] = useState(false);
  const [width, setWidth] = useState(0);
  const [iframe, setIframe] = useState<HTMLIFrameElement | null>(null);
  useEffect(() => {
    if (!iframe) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.round(entry!.contentRect.width)),
    );
    observer.observe(iframe);
    return () => observer.disconnect();
  }, [iframe]);
  return (
    <div className="preview" data-phone={phone}>
      {html ? (
        <>
          <div className="viewport" role="group" aria-label="Preview size">
            <span>{width > 0 ? width + " px" : ""}</span>
            <button
              title="Use available width"
              aria-label="Use available width"
              aria-pressed={!phone}
              onClick={() => setPhone(false)}
            >
              <Icon name="desktop" />
            </button>
            <button
              title="Phone width (390 px)"
              aria-label="Phone width"
              aria-pressed={phone}
              onClick={() => setPhone(true)}
            >
              <Icon name="phone" />
            </button>
            <PreviewTheme
              dark={dark}
              toggle={() => {
                setDark(!dark);
                applyTheme(iframe, !dark);
              }}
            />
          </div>
          <iframe
            style={{ colorScheme: dark ? "dark" : "light" }}
            onLoad={(event) => applyTheme(event.currentTarget, dark)}
            key={revision}
            title="Example preview"
            ref={setIframe}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            srcDoc={html}
          />
        </>
      ) : (
        <p className="waiting">Review the shared code, then choose Run.</p>
      )}
    </div>
  );
}

function PreviewTheme({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <button
      aria-label="Dark preview"
      title={dark ? "Use light preview" : "Use dark preview"}
      aria-pressed={dark}
      onClick={toggle}
    >
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}
