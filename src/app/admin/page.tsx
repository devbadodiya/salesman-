"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordAuthForm } from "@/components/PasswordAuthForm";
import { NotificationBell } from "@/components/NotificationBell";
import { TrackingPanel } from "./TrackingPanel";
import { AssignRoutePanel } from "./AssignRoutePanel";

type Tab = "tracking" | "assign";

export default function AdminPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.viewer, isAuthenticated ? {} : "skip");
  const router = useRouter();
  const { signOut } = useAuthActions();
  const [tab, setTab] = useState<Tab>("tracking");

  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated && viewer && viewer.role !== "ADMIN") {
      router.replace("/field");
    }
  }, [isLoading, isAuthenticated, viewer, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center p-8 text-sm text-zinc-500">
        Loading…
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-full flex-1 flex-col bg-zinc-50 dark:bg-black">
        <header className="shrink-0 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3 px-4 py-3">
            <Link
              href="/"
              className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              RouteTrack
            </Link>
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              Dealer portal
            </span>
          </div>
        </header>
        <div className="flex flex-1 flex-col justify-center px-4 py-10">
          <PasswordAuthForm
            afterAuthRedirect="/admin"
            headingSignIn="Dealer sign in"
            headingSignUp="Dealer sign up"
            subheading="Use your dealer email. New here? Create a dealer account."
            idPrefix="admin-"
            footerLink={{ href: "/login", label: "Sales team — sign in here" }}
          />
        </div>
      </div>
    );
  }

  if (viewer === undefined) {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center p-8 text-sm text-zinc-500">
        Loading…
      </div>
    );
  }

  if (!viewer || viewer.role !== "ADMIN") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center p-8 text-sm text-zinc-500">
        Redirecting…
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 shrink-0 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold">Dealer dashboard</h1>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {viewer.email ?? "—"} · {viewer.salesCode ?? "—"}
            </p>
          </div>
                <div className="flex items-center gap-2">
                  <div
                    role="tablist"
                    className="hidden items-center rounded-xl border border-zinc-200 p-0.5 sm:flex dark:border-zinc-700"
                  >
                    <TabButton
                      active={tab === "tracking"}
                      onClick={() => setTab("tracking")}
                    >
                      Live tracking
                    </TabButton>
                    <TabButton
                      active={tab === "assign"}
                      onClick={() => setTab("assign")}
                    >
                      Assign route
                    </TabButton>
                  </div>
                  <NotificationBell />
                  <button
                    type="button"
                    className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium dark:border-zinc-700"
              onClick={() => {
                void (async () => {
                  await signOut();
                  router.replace("/admin");
                  router.refresh();
                })();
              }}
            >
              Sign out
            </button>
          </div>
        </div>
        <div className="border-t border-zinc-200 px-4 py-2 sm:hidden dark:border-zinc-800">
          <div
            role="tablist"
            className="flex items-center rounded-xl border border-zinc-200 p-0.5 dark:border-zinc-700"
          >
            <TabButton
              active={tab === "tracking"}
              onClick={() => setTab("tracking")}
              fullWidth
            >
              Live tracking
            </TabButton>
            <TabButton
              active={tab === "assign"}
              onClick={() => setTab("assign")}
              fullWidth
            >
              Assign route
            </TabButton>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4">
        {tab === "tracking" ? <TrackingPanel /> : <AssignRoutePanel />}
      </main>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
  fullWidth = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-sm transition ${
        fullWidth ? "flex-1" : ""
      } ${
        active
          ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
          : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}
