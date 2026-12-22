"use client";
// app/notes/panes.tsx: a client component. The instance holds functions, so a server component can't make it.
import { createJali, row } from "jali-layout";
import { defaultFeatures } from "jali-layout/features";
import { JaliRoot, definePane, useCreateJali } from "jali-layout/react";
import { urlSync } from "jali-layout/url";
import { useNextLocation } from "./use-next-location";

const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,
  Component: ({ params }) => <article>Note {params.id}</article>,
});

export function Panes() {
  const location = useNextLocation();
  const jali = useCreateJali(() =>
    createJali({
      panes: [note],
      layout: row(note({ id: 1 }), note({ id: 2 })),
      features: [...defaultFeatures(), urlSync({ location })],
      // The first render fits this size on the server and in the browser. <JaliRoot> then measures the real one.
      size: { width: 1280, height: 800 },
    }),
  );
  return <JaliRoot jali={jali} aria-label="Notes" />;
}
