"use client";

import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(
    api.users.viewer,
    isAuthenticated ? {} : "skip",
  );
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace("/login");
      return;
    }
    if (viewer === undefined) return;
    if (viewer === null) {
      router.replace("/login");
      return;
    }
    router.replace(viewer.role === "ADMIN" ? "/admin" : "/field");
  }, [isLoading, isAuthenticated, viewer, router]);

  return (
    <div className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
      Loading…
    </div>
  );
}
