import { definePane } from "jali-layout/react";

export const note = definePane("note", {
  params: { id: Number },
  title: ({ id }) => `Note ${id}`,

  Component({ params, openBeside }) {
    const next = params.id + 1;
    const openNext = () => openBeside(note({ id: next }));
    return (
      <article className="note">
        <h3>Note {params.id}</h3>
        <button onClick={openNext}>Open note {next}</button>
      </article>
    );
  },
});
