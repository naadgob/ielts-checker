import { redirect } from "next/navigation";
import { SignIn } from "@/components/SignIn/SignIn";
import { isTeacher } from "@/server/auth/request";
import { privateMetadata } from "../../private-metadata";

export const metadata = privateMetadata;

export default async function SignInPage() {
  if (await isTeacher()) redirect("/teacher");
  return <SignIn />;
}
