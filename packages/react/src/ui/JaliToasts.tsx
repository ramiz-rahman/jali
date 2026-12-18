import type { Toast } from "@jali/core";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useJaliIcons } from "../icons/context";
import { useJali, useJaliEvent } from "../state/hooks";

export interface JaliToastsProps {
  /** How long a toast stays before dismissing, in ms. Default `5000`; `0` keeps toasts until dismissed. */
  duration?: number | undefined;
  /** Maximum number of toasts shown at once. Default `3`. */
  max?: number | undefined;
  /** Label for the Undo button on undoable toasts. Default `"Undo"`. */
  undoLabel?: string | undefined;
  /** Accessible label for each toast's dismiss button. Default `jali.messages.pane.closeTip`. */
  dismissLabel?: string | undefined;
  /** Accessible label for the toast region. Default `"Notifications"`. */
  label?: string | undefined;
  className?: string | undefined;
}

interface ActiveToast extends Toast {
  id: number;
}

const listStyle: CSSProperties = {
  position: "fixed",
  insetInlineEnd: 16,
  insetBlockEnd: 16,
  zIndex: "var(--jali-z-dialog, 900)",
  display: "flex",
  flexDirection: "column",
  gap: 8,
  maxWidth: 360,
  pointerEvents: "none",
};

const cardStyle = (error?: boolean): CSSProperties => ({
  pointerEvents: "auto",
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "8px 12px",
  borderRadius: "var(--jali-radius, 6px)",
  border: `1px solid ${error ? "var(--jali-failed, currentColor)" : "var(--jali-border, rgba(128,128,128,.3))"}`,
  background: "var(--jali-surface, Canvas)",
  color: "var(--jali-text, CanvasText)",
  boxShadow: "0 6px 20px rgba(0, 0, 0, .18)",
  fontSize: "0.875rem",
  lineHeight: 1.35,
});

const actionStyle: CSSProperties = {
  background: "transparent",
  border: "1px solid var(--jali-border, currentColor)",
  borderRadius: "var(--jali-radius-control, 4px)",
  color: "inherit",
  padding: "2px 8px",
  font: "inherit",
  fontWeight: 500,
  cursor: "pointer",
  flexShrink: 0,
};

const dismissStyle: CSSProperties = {
  background: "transparent",
  border: 0,
  color: "var(--jali-text-muted, inherit)",
  padding: 2,
  display: "inline-flex",
  alignItems: "center",
  cursor: "pointer",
  flexShrink: 0,
};

/**
 * Built-in, opt-in toast stack for Jali's `toast` events (such as closing or tucking a pane with Undo).
 * Render inside `<JaliRoot overlays={<JaliToasts />}>` when your app does not wire its own toaster.
 */
export function JaliToasts({
  duration = 5000,
  max = 3,
  undoLabel = "Undo",
  dismissLabel,
  label = "Notifications",
  className,
}: JaliToastsProps = {}) {
  const jali = useJali();
  const closeLabel = dismissLabel ?? jali.messages.pane.closeTip;
  const icon = useJaliIcons();
  const [items, setItems] = useState<readonly ActiveToast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const t = timers.current.get(id);
    if (t !== undefined) {
      clearTimeout(t);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const t of active.values()) clearTimeout(t);
      active.clear();
    };
  }, []);

  useJaliEvent("toast", (toast) => {
    const id = ++nextId.current;
    setItems((prev) => {
      const next = [...prev, { ...toast, id }];
      const dropped = next.length > max ? next.slice(0, next.length - max) : [];
      for (const d of dropped) {
        const t = timers.current.get(d.id);
        if (t !== undefined) {
          clearTimeout(t);
          timers.current.delete(d.id);
        }
      }
      return next.slice(-max);
    });
    if (duration > 0) {
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
    }
  });

  return (
    <div
      className={className ? `jali-toasts ${className}` : "jali-toasts"}
      role={items.length ? "region" : undefined}
      aria-label={items.length ? label : undefined}
      style={listStyle}
    >
      {["status", "alert"].map((role) => (
        <div key={role} role={role} style={{ display: "contents" }}>
          {items
            .filter((item) => (item.error ? role === "alert" : role === "status"))
            .map((item) => (
              <div
                key={item.id}
                className="jali-toast"

                data-error={item.error ? "" : undefined}
                style={cardStyle(item.error)}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>{item.title}</div>
                  {item.description ? (
                    <div
                      style={{
                        fontSize: "0.8em",
                        color: "var(--jali-text-muted, inherit)",
                        opacity: 0.85,
                      }}
                    >
                      {item.description}
                    </div>
                  ) : null}
                </div>
                {item.undo ? (
                  <button
                    type="button"
                    className="jali-toast-undo"
                    style={actionStyle}
                    onClick={() => {
                      dismiss(item.id);
                      jali.actions.undo();
                    }}
                  >
                    {undoLabel}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="jali-toast-dismiss"
                  aria-label={closeLabel}
                  style={dismissStyle}
                  onClick={() => dismiss(item.id)}
                >
                  <icon.close size={14} aria-hidden />
                </button>
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}
