import type { ComponentProps } from "react";
import { SelectContent as Content } from "@jali-examples/shared/ui/atoms/select";
export {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@jali-examples/shared/ui/atoms/select";

// Markets uses a denser menu, styled in styles/atoms.css.
export function SelectContent(props: ComponentProps<typeof Content>) {
  return <Content sideOffset={4} {...props} />;
}
