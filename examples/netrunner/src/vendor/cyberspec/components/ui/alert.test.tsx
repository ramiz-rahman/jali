import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Alert } from "./alert";

describe("Alert", () => {
  it("does not nest <p> inside <p> when children contain paragraphs (#107)", () => {
    const html = renderToStaticMarkup(
      <Alert title="Couldn’t reach Cloudflare" tone="danger">
        <p>First cause</p>
        <p>The transfers and the HTTP/3 check weren’t run: they go to Cloudflare too.</p>
      </Alert>,
    );
    expect(html).not.toMatch(/<p\b[^>]*data-kit="alert-text"/);
    expect(html).toMatch(/<div\b[^>]*data-kit="alert-text"/);
  });
});
