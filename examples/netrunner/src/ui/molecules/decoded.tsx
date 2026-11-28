/**
 * A value that decodes into place, as CyberSpec's GlitchText does, but with its punctuation held and its letters and
 * digits as noise until read (`useDecoded`): an address mid-decode keeps its shape and is never another address. Only
 * at FX "full". Screen readers get the real text throughout: it sits in a hidden span beside the animated copy.
 */
import { useDecoded, useFxLevel } from "../lib/motion";

export function Decoded({
  children,
  className,
  as: Tag = "span",
}: {
  children: string;
  className?: string;
  as?: "span" | "strong";
}) {
  const shown = useDecoded(children, useFxLevel() === "full");
  return (
    <Tag className={className}>
      <span data-sr-only>{children}</span>
      <span aria-hidden>{shown}</span>
    </Tag>
  );
}
