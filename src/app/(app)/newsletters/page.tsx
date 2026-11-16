import { redirect } from "next/navigation";

// The newsletter module opens on its work screen: the units.
export default function NewslettersHomePage() {
  redirect("/newsletters/units");
}
