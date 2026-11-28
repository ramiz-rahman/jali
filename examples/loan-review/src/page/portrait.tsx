/**
 * An applicant's photo, as every application on file has one: `public/media/applicants/<name>.webp`, named after the
 * borrower (a joint application's photo shows both). The photos are AI-generated, of made-up people. `PHOTOS` lists
 * the files there, so nothing is asked for that isn't (a loan officer, a name still loading): there, and until a photo
 * loads, the borrower's initials stand in its place. The name is always said beside it, so the photo itself says
 * nothing to a screen reader.
 */
import { useState } from "react";
import { initials } from "../model/words";

/** A borrower's photo file: "Kevin O'Brien" is "kevin-obrien". */
export const portraitSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** The photos in public/media/applicants, by file name (portrait.test.ts checks the two agree). */
export const PHOTOS = new Set<string>([
  "aisha-williams",
  "andrew-lopez",
  "anthony-martinez",
  "ashley-wilson",
  "brian-scott",
  "carlos-hernandez",
  "christopher-hall",
  "daniel-lee",
  "david-patel",
  "emily-carter",
  "ethan-baker",
  "grace-turner",
  "hannah-kim",
  "jason-miller",
  "jessica-campbell",
  "joshua-king",
  "kenneth-moore",
  "kevin-obrien",
  "linda-thompson",
  "marcus-johnson",
  "megan-young",
  "michael-brooks",
  "natalie-evans",
  "nicole-adams",
  "olivia-hill",
  "patricia-gonzalez",
  "rachel-green",
  "robert-nguyen",
  "ryan-allen",
  "samantha-wright",
  "sofia-ramirez",
  "stephanie-clark",
  "steven-collins",
  "tyrone-davis",
  "victoria-reed",
  "william-parker",
]);

export function Portrait({
  name,
  className,
}: {
  name: string | undefined;
  className?: string | undefined;
}) {
  // Keyed by name, so a new borrower's photo gets its own chance to load.
  return <Face key={name ?? ""} name={name} className={className} />;
}

function Face({ name, className }: { name: string | undefined; className?: string | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`lr-portrait ${className ?? ""}`} aria-hidden>
      {name ? initials(name) : ""}
      {name && PHOTOS.has(portraitSlug(name)) && !failed ? (
        <img
          src={`./media/applicants/${portraitSlug(name)}.webp`}
          alt=""
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}
