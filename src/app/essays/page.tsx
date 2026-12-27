import { redirect } from "next/navigation";

/** The old address of "My work": it may be in a bookmark. */
export default function EssaysPage() {
  redirect("/my-work");
}
