import { useId } from "react";
import { createRoot } from "react-dom/client";
import { createJali } from "jali-layout";
import { definePane, JaliRoot } from "jali-layout/react";
import "jali-layout/styles.css";

const places = [
  ["Lake Como", "Italy", "A silver wake trails the last ferry home."],
  ["Lake Bled", "Slovenia", "Pine shadows stretch across the shallows."],
  ["Lake Annecy", "France", "The moon rises over the old town."],
];

const page = definePane("journal", {
  params: { id: Number },
  title: ({ id }) => `Field note ${id}`,
  width: { min: 280 },
  Component({ params, openBeside }) {
    const id = params.id;
    const [lake, country, text] = places[id - 1] ?? places[0]!;
    const next = (id % places.length) + 1;
    return (
      <article data-id={id}>
        <Landscape />
        <small>
          {country} · 0{id} / 0{places.length}
        </small>
        <h1>{lake}</h1>
        <p>{text}</p>
        <button onClick={() => openBeside(page({ id: next }))}>
          Open note {next} <span aria-hidden>→</span>
        </button>
      </article>
    );
  },
});

const jali = createJali({
  panes: [page],
  layout: page({ id: 1 }),
});

createRoot(document.getElementById("root")!).render(<JaliRoot jali={jali} />);

function Landscape() {
  const sky = useId();
  return (
    <svg viewBox="0 0 400 200" aria-hidden="true">
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor="#b2c7ec" />
          <stop offset=".62" stopColor="#ffe3bf" />
          <stop offset="1" stopColor="#7898cd" />
        </linearGradient>
      </defs>
      <path fill={`url(#${sky})`} d="M0 0h400v200H0z" />
      <circle fill="#fff8d5" cx="257" cy="68" r="33" />
      <path fill="#acabc9" d="M0 108 52 69l24 9 35-18 53 38 42-21 48 26 77-60 76 49v36H0z" />
      <path fill="#737fb6" d="M0 60 74 92l48-13 84 43 70-33 25 6 99-50v87H0z" />
      <path fill="#425e99" d="M0 59 80 97l42 6 82 31H0zm400 20-60 20-51 24-51 11h162z" />
      <path fill="#2c4276" d="M0 96q102 32 134 45H0zm400 9-119 36h119z" />
      <path fill="#ffedcd" d="M202 137h66l-48 3zm-8 9h68l-42 3zm6 11h46l-32 2zm10 11h25l-16 2z" />
      <path fill="#172f55" d="M0 129 70 160l42 8 74 32H0zm400 15-60 25-40 4-76 27h176z" />
      {[10, 27, 48, 61, 81, 98, 107, 325, 340, 361, 378, 396].map((x) => (
        <path
          key={x}
          fill="#112543"
          transform={`translate(${x}, 200) scale(${1.45 - Math.min(x, 400 - x) / 100})`}
          d="M0-92l-9 35h4l-8 24h5l-10 33h36L8-33h5L5-57h4z"
        />
      ))}
      <path
        d="M105 42q6-2 10 3 2-6 9-7m8-9q5-1 8 3 2-5 7-5"
        fill="none"
        stroke="#39476b"
        strokeWidth="1.6"
      />
    </svg>
  );
}
