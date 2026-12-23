import { redirect } from "next/navigation";

// Folded into the Wealth tab (v2). Kept so old links, push payloads and
// installed-app shortcuts still land on the right panel.
export default function Page() {
  redirect("/wealth?tab=net-worth");
}
