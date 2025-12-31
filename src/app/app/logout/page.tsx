"use client";

export const dynamic = "force-dynamic";

import { useEffect } from "react";
import { useRouter } from "nextjs13-progress";
import { PageLoader } from "@/components/loaders/PageLoader";

export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    async function logout() {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
    }
    logout();
  }, [router]);

  return <PageLoader />;
}
