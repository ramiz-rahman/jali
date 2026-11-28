import type { PaneProps } from "jali-layout/react";
import type { RelatedList } from "../../../data/types";
import type { useRelated } from "../../../data/hooks";
import { relatedRef } from "../../../data/refs";
import { formatCount } from "../../format";
import { errorText, isLoading } from "../../../ui/lib/gate";
import { ErrorState, Loading } from "../../../ui/atoms/states";

/** The lists of rows that point at this record, each a link to them. Its own keys are its fields' links, above. */
export function Related({
  related,
  openBeside,
}: {
  related: ReturnType<typeof useRelated>;
  openBeside: PaneProps["openBeside"];
}) {
  const list = related.data ?? [];
  return (
    <>
      <div className="pk-sec">Related records</div>
      {isLoading(related) ? (
        <Loading />
      ) : related.isError ? (
        <ErrorState message={errorText(related) ?? ""} />
      ) : list.length === 0 ? (
        <div className="pk-meta" style={{ padding: "4px 14px" }}>
          Nothing points here.
        </div>
      ) : (
        <div className="rec-related">
          {list.map((r) => (
            <RelatedLink key={r.label + r.table} list={r} openBeside={openBeside} />
          ))}
        </div>
      )}
    </>
  );
}

function RelatedLink({
  list,
  openBeside,
}: {
  list: RelatedList;
  openBeside: PaneProps["openBeside"];
}) {
  return (
    <div className="pk-field" style={{ minHeight: 28 }}>
      <button
        className="pk-link"
        style={{ textAlign: "left" }}
        onClick={() => openBeside(relatedRef(list))}
      >
        {list.label}
      </button>
      <span className="pk-fig pk-meta">{formatCount(list.count)}</span>
    </div>
  );
}
