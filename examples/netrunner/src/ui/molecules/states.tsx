/**
 * A pane's states before its content, so loading, empty and failed read the same everywhere. Built on CyberSpec's
 * Loader, Alert and Button.
 */
import type { ReactNode } from "react";
import { Alert } from "#src/vendor/cyberspec/components/ui/alert.tsx";
import { Button } from "#src/vendor/cyberspec/components/ui/button.tsx";
import { Loader } from "#src/vendor/cyberspec/components/ui/loader.tsx";

/** Nothing to show yet: what is missing, and what to do about it. */
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="state state-empty">
      <p className="state-title">{title}</p>
      {children ? <div className="state-text">{children}</div> : null}
      {action ? <div className="state-action">{action}</div> : null}
    </div>
  );
}

/** Waiting on something: says what. */
export function Loading({ label }: { label: string }) {
  return (
    <div className="state state-loading" role="status">
      <Loader label={label} />
    </div>
  );
}

/** Something failed: what happened, and what to do. `retry` puts a button under it. */
export function Failed({
  title,
  children,
  retry,
}: {
  title: string;
  children?: ReactNode;
  retry?: () => void;
}) {
  return (
    <div className="state state-failed">
      <Alert tone="danger" title={title}>
        {children}
      </Alert>
      {retry ? (
        <Button size="sm" onClick={retry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
