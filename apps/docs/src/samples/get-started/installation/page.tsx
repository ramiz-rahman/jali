// app/notes/page.tsx
import { Suspense } from "react";
import { Panes } from "./panes";

export default function NotesPage() {
  return (
    <main style={{ height: "100dvh" }}>
      <Suspense>
        <Panes />
      </Suspense>
    </main>
  );
}
