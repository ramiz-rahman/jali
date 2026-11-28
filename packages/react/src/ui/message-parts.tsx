/** How Jali's own parts render a message's pieces: emphasis inside it, and its parts in order. */
import { Fragment, type ReactNode } from "react";

/** Emphasis inside a message (`messages.chooser.heading(title, bold)`). */
export const bold = (text: string) => <b>{text}</b>;

/** A message's parts, in the order the message gives them. */
export const Parts = ({ of }: { of: ReactNode[] }) => (
  <>
    {of.map((part, i) => (
      <Fragment key={i}>{part}</Fragment>
    ))}
  </>
);
