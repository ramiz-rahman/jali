/**
 * A packet's headers as a stack of slabs, outermost first, each in its layer's colour: the protocol's short name,
 * the line that sums it up, and its size. Opened, a slab shows the header's full name and its bytes, then its fields
 * as a two-column read: what the field is, in a reading face, and its value, in mono, with any gloss in brackets set
 * back ("80 (http)" reads as 80, then http). Values line up down the whole tree, whatever the depth.
 *
 * Keys and screen readers get the SDK's tree: one tab stop, arrows to move, Right and Left to open and close. A row's
 * parts sit in grid cells, so the spaces between them draw nothing; they keep its name "HTTP GET /", not "HTTPGET /".
 */
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  type TreeItemData,
} from "@ui-sdk/react/tree";
import { ChevronRight, Lock, TriangleAlert } from "lucide-react";
import { displayLayer, valueParts } from "#src/packets/fields.ts";
import type { Field, Header, Packet } from "#src/packets/types.ts";

/** The text typeahead matches, and the SDK's picture of the whole tree, closed branches included. */
const toData = (f: Field): TreeItemData => ({
  value: f.id,
  label: f.value ? `${f.name} ${f.value}` : f.name,
  children: f.children?.length ? f.children.map(toData) : undefined,
});

/** The bytes a field spans, as a person counts them: "bytes 34–65", "byte 47". */
export function byteSpan(f: Pick<Field, "offset" | "length">): string {
  if (!f.length) return "no bytes of its own";
  return f.length === 1 ? `byte ${f.offset}` : `bytes ${f.offset}–${f.offset + f.length - 1}`;
}

export function DissectionTree({
  p,
  label,
  value,
  onValueChange,
  expanded,
  onExpandedChange,
}: {
  p: Packet;
  label: string;
  value: string | null;
  onValueChange: (value: string | null) => void;
  expanded: string[];
  onExpandedChange: (expanded: string[]) => void;
}) {
  return (
    <Tree
      className="pk-dx"
      aria-label={label}
      items={p.headers.map(toData)}
      value={value}
      activation="automatic"
      expandOnPress={false}
      onValueChange={(v) => onValueChange(typeof v === "string" ? v : null)}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
    >
      {p.headers.map((h) => (
        <HeaderSlab key={h.id} h={h} />
      ))}
    </Tree>
  );
}

function Chevron() {
  return (
    <TreeItemIndicator className="pk-dx-chev">
      <ChevronRight aria-hidden size={14} strokeWidth={2.25} />
    </TreeItemIndicator>
  );
}

function HeaderSlab({ h }: { h: Header }) {
  const sealed = displayLayer(h) === "crypt";
  const fields = h.children ?? [];
  return (
    <TreeItem
      value={h.id}
      label={`${h.short} ${h.value}`}
      className="pk-dx-slab"
      // The frame is the capture's note about the packet, not a header on the wire: it takes no layer's colour.
      data-layer={h.proto === "frame" ? undefined : displayLayer(h)}
      data-meta={h.proto === "frame" ? "" : undefined}
      data-focus-quiet=""
    >
      <TreeItemLabel className="pk-dx-head">
        {fields.length ? <Chevron /> : <span className="pk-dx-chev" aria-hidden />}
        <span className="pk-dx-tag">
          {sealed ? <Lock aria-hidden size={11} strokeWidth={2.5} /> : null}
          {h.short}
        </span>{" "}
        <span className="pk-dx-sum">{h.value || h.name}</span>{" "}
        {h.length ? <span className="pk-dx-size">{h.length} B</span> : null}
        {/* Shown while it's open: what the short name stands for, and where it sits. */}
        <span className="pk-dx-full">
          <span data-sr-only>, </span>
          {h.name}
          {h.length ? <span className="pk-dx-span"> · {byteSpan(h)}</span> : null}
        </span>
      </TreeItemLabel>
      {fields.length ? (
        <TreeGroup className="pk-dx-group">
          {fields.map((f) => (
            <FieldRow key={f.id} f={f} />
          ))}
        </TreeGroup>
      ) : null}
    </TreeItem>
  );
}

function FieldRow({ f }: { f: Field }) {
  const { main, note } = valueParts(f.value);
  const kids = f.children ?? [];
  return (
    <TreeItem
      value={f.id}
      label={f.value ? `${f.name} ${f.value}` : f.name}
      className="pk-dx-item"
      data-layer={f.layer}
      data-warn={f.warn ? "" : undefined}
      data-focus-quiet=""
    >
      <TreeItemLabel className="pk-dx-row">
        {kids.length ? <Chevron /> : <span className="pk-dx-chev" aria-hidden />}
        <span className="pk-dx-name">
          {f.warn ? <span data-sr-only>Warning: </span> : null}
          {f.name}
          {f.value ? <span data-sr-only>: </span> : null}
        </span>{" "}
        {f.value ? (
          <span className="pk-dx-val">
            {f.warn ? <TriangleAlert aria-hidden size={12} strokeWidth={2.5} /> : null}
            {main}
            {note ? <span className="pk-dx-gloss"> ({note})</span> : null}
          </span>
        ) : null}{" "}
        {f.length ? <span className="pk-dx-size">{f.length} B</span> : null}
      </TreeItemLabel>
      {kids.length ? (
        <TreeGroup className="pk-dx-group">
          {kids.map((k) => (
            <FieldRow key={k.id} f={k} />
          ))}
        </TreeGroup>
      ) : null}
    </TreeItem>
  );
}
