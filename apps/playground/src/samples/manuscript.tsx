// The same editable document works in a row, a tab or a folded pane.
export function Manuscript({ title }: { title: string }) {
  const draft = title === "Draft";
  const heading: Record<string, string> = {
    Draft: "After the ferry",
    Review: "First impressions",
    Comments: "Comments",
    History: "History",
  };
  const text: Record<string, string> = {
    Draft:
      "The last ferry left at six. By seven, the only light on the island came from the keeper’s kitchen.\n\nI followed a path through the thrift and sea grass. Every few steps, the wind turned the pages of my notebook.",
    Review:
      "Keep the opening. The detail about the kitchen makes the whole island feel inhabited.\n\nCould we hear the foghorn before we see the lighthouse? It would give the walk a little more tension.",
    History:
      "Version 3  ·  Today\nMoved the ferry scene to the opening.\n\nVersion 2  ·  Yesterday\nAdded the walk along the headland.",
    Comments: "Do we have the keeper’s name? Let’s include it in the photo credit.",
  };
  return (
    <article className="page">
      {draft && <Headland />}
      <small>{draft ? "Field notes  /  07" : "Editorial  /  " + title}</small>
      <h1>{heading[title]}</h1>
      <Byline draft={draft} />
      {title === "Review" && <blockquote>“The last ferry left at six.”</blockquote>}
      <textarea aria-label={title} defaultValue={text[title]} placeholder="Write here…" />
    </article>
  );
}

function Headland() {
  return (
    <svg viewBox="0 0 360 148" aria-hidden="true">
      <rect width="360" height="148" fill="#ffcfab" />
      <circle cx="105" cy="68" r="42" fill="#fff1cc" />
      <path fill="#c79299" d="M0 74 32 68 66 77 137 86H0Z" />
      <path fill="#758eb0" d="M0 85H360V148H0Z" />
      <path fill="#ffe1b1" d="M60 89h90l-57 4zm23 10h48l-40 4zm-6 13h42l-20 3z" />
      <path fill="#375476" d="M90 148l83-26 25-28 54-18 108 4v68Z" />
      <path fill="#182f4b" d="M144 148l84-23 21-24 111-35v82Z" />
      <path fill="#fff3d9" d="M242 84l5-48h12l5 45z" />
      <path fill="#bd5142" d="M245 54h16l1 12h-18z" />
      <path fill="#23314c" d="M242 34h22l-11-10zm2 11h18v3h-18zm5-10h8v10h-8z" />
      <path
        stroke="#34364e"
        strokeWidth="1.8"
        fill="none"
        d="M148 37q7-3 11 4 3-8 11-8m9-10q5-2 8 3 2-6 8-6"
      />
    </svg>
  );
}

function Byline({ draft }: { draft: boolean }) {
  return (
    <div className="byline">
      <b>{draft ? "JL" : "AM"}</b>
      {draft ? "June Lee" : "Alex Morgan"}
      <span>{draft ? "Writer" : "Editor"}</span>
    </div>
  );
}
