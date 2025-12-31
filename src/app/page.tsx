import { redirect } from "next/navigation";
import { getAuthPayload } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Home() {
  const auth = await getAuthPayload();

  if (auth) {
    redirect("/app");
  } else {
    redirect("/login");
  }
}
