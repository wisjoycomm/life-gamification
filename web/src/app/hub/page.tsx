import { redirect } from "next/navigation";
import { viewHref } from "../../ui/shell/navigation";

export default function HubPage() {
  redirect(viewHref("hub"));
}
