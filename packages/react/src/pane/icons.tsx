import { useJaliIcons } from "../icons/context";
import { useStore } from "../state/context";
import { ICON } from "../icons/sized";
import { Guard } from "../ui/Guard";

/**
 * The kind's icon, or the instance's `defaultKind` icon (a square) for an unknown kind or one without an icon. By
 * default it is a pane title's icon, sized by `--jali-icon-header` + 2px; pass `size` and `className` to draw it
 * elsewhere.
 */
export function KindIcon({
  kind,
  size,
  className,
}: {
  kind: string;
  size?: number;
  className?: string;
}) {
  const { defaultKind } = useJaliIcons();
  const custom = useStore().env.kinds.get(kind)?.icon;
  const Icon = custom ?? defaultKind;
  const at = size === undefined ? ICON.title : { size, className: undefined };
  const el = <Icon size={at.size} className={className ?? at.className} aria-hidden />;
  // A kind's icon is the app's code: one that throws draws nothing, and the pane stays.
  return custom ? <Guard>{el}</Guard> : el;
}
