"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import {
  useConvexAuth,
  useMutation,
  useQuery,
} from "convex/react";
import { api } from "@/convex/_generated/api";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { NotificationBell } from "@/components/NotificationBell";
import { DeliverDialog } from "@/components/DeliverDialog";
import { TimeAgo } from "@/components/TimeAgo";

const FieldMap = dynamic(() => import("@/components/FieldMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-zinc-500">
      Loading map…
    </div>
  ),
});

type MeLocation = {
  lat: number;
  lng: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
};

const POSITION_PUSH_MIN_INTERVAL_MS = 4_000;
const POSITION_PUSH_MIN_METERS = 6;

function haversineMeters(a: MeLocation, b: MeLocation): number {
  const toRad = (n: number) => (n * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(x));
}

export default function FieldPage() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(
    api.users.viewer,
    isAuthenticated ? {} : "skip",
  );
  const assignments = useQuery(
    api.assignments.mine,
    isAuthenticated && viewer?.role === "SALES" ? {} : "skip",
  );
  const upsertLocation = useMutation(api.liveLocations.upsertMine);
  const markVisited = useMutation(api.assignments.markStopVisited);
  const router = useRouter();
  const { signOut } = useAuthActions();

  const [me, setMe] = useState<MeLocation | null>(null);
  const [meUpdatedAt, setMeUpdatedAt] = useState<number | null>(null);
  const [tracking, setTracking] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPushedRef = useRef<{ at: number; loc: MeLocation } | null>(null);

  const [deliverTarget, setDeliverTarget] = useState<{
    assignmentId: Id<"routeAssignments">;
    routeStopId: Id<"routeStops">;
    label: string;
  } | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace("/login?callbackUrl=/field");
      return;
    }
    if (viewer && viewer.role !== "SALES") {
      router.replace("/admin");
    }
  }, [isLoading, isAuthenticated, viewer, router]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== "undefined") {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const startTracking = () => {
    setGeoError(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGeoError("Geolocation is not available on this device.");
      return;
    }
    if (watchIdRef.current !== null) return;
    setTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const loc: MeLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
          heading:
            typeof pos.coords.heading === "number" &&
            !Number.isNaN(pos.coords.heading)
              ? pos.coords.heading
              : null,
          speed:
            typeof pos.coords.speed === "number" &&
            !Number.isNaN(pos.coords.speed)
              ? pos.coords.speed
              : null,
        };
        setMe(loc);
        setMeUpdatedAt(Date.now());
        const last = lastPushedRef.current;
        const now = Date.now();
        const movedEnough =
          !last ||
          haversineMeters(last.loc, loc) >= POSITION_PUSH_MIN_METERS;
        const timeEnough = !last || now - last.at >= POSITION_PUSH_MIN_INTERVAL_MS;
        if (movedEnough || timeEnough) {
          lastPushedRef.current = { at: now, loc };
          void upsertLocation({
            lat: loc.lat,
            lng: loc.lng,
            accuracy: loc.accuracy ?? undefined,
            heading: loc.heading ?? undefined,
            speed: loc.speed ?? undefined,
          });
        }
      },
      (err) => {
        setGeoError(err.message || "Could not get your location.");
        setTracking(false);
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
      },
      { enableHighAccuracy: true, maximumAge: 2_000, timeout: 20_000 },
    );
  };

  const stopTracking = () => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTracking(false);
  };

  /** Latest assigned route from admin — same stops/order as dealer created. */
  const primaryAssignment = useMemo(() => {
    if (!assignments || assignments.length === 0) return null;
    return assignments[0];
  }, [assignments]);

  const mapStops = useMemo(() => {
    if (!primaryAssignment) return [];
    return primaryAssignment.stops.map((s) => ({
      _id: String(s._id),
      lat: s.lat,
      lng: s.lng,
      label: s.label,
      orderIndex: s.orderIndex,
      kind: s.kind,
      visitedAt: s.visitedAt,
      deliveredAt: s.deliveredAt,
    }));
  }, [primaryAssignment]);

  const routeColor = primaryAssignment?.route?.color ?? "#2563eb";

  if (isLoading || (isAuthenticated && viewer === undefined)) {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center p-8 text-sm text-zinc-500">
        Loading…
      </div>
    );
  }

  if (!viewer || viewer.role !== "SALES") {
    return (
      <div className="flex min-h-full flex-1 items-center justify-center p-8 text-sm text-zinc-500">
        Redirecting…
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-10 shrink-0 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h1 className="text-base font-semibold">Field</h1>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {viewer.name ?? "—"} · ID {viewer.salesCode ?? "—"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <button
              type="button"
              onClick={tracking ? stopTracking : startTracking}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                tracking
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-zinc-200 dark:border-zinc-700"
              }`}
              aria-pressed={tracking}
            >
              {tracking ? "GPS on" : "Turn on GPS"}
            </button>
            <button
              type="button"
              className="rounded-xl border border-zinc-200 px-3 py-2 text-sm font-medium dark:border-zinc-700"
              onClick={() => {
                void (async () => {
                  stopTracking();
                  await signOut();
                  router.replace("/login");
                })();
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">
        <section className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
          <div className="h-64 w-full sm:h-80">
            <FieldMap
              className="h-full w-full min-h-0"
              me={me}
              stops={mapStops}
              routeColor={routeColor}
              heading={me?.heading ?? null}
            />
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            <span className="flex items-center gap-2">
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  tracking ? "bg-emerald-500" : "bg-zinc-400"
                }`}
              >
                {tracking ? (
                  <span className="absolute inset-0 inline-flex animate-ping rounded-full bg-emerald-400 opacity-75" />
                ) : null}
              </span>
              {me ? (
                <>
                  {meUpdatedAt ? <TimeAgo ts={meUpdatedAt} /> : "live"}
                  {` · ${me.lat.toFixed(5)}, ${me.lng.toFixed(5)}`}
                  {me.accuracy !== null ? ` · ±${Math.round(me.accuracy)} m` : ""}
                  {me.speed !== null && me.speed > 0.3
                    ? ` · ${Math.round(me.speed * 3.6)} km/h`
                    : ""}
                </>
              ) : tracking ? (
                "Waiting for GPS…"
              ) : (
                "GPS off"
              )}
            </span>
            <span>
              {primaryAssignment?.route?.name
                ? primaryAssignment.route.name
                : "No route"}
              {mapStops.length > 0
                ? ` · ${mapStops.length} point${mapStops.length === 1 ? "" : "s"}`
                : ""}
            </span>
          </div>
          {geoError ? (
            <div className="border-t border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {geoError}
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold">Today’s tasks</h2>
            {assignments === undefined ? (
              <span className="text-xs text-zinc-500">Loading…</span>
            ) : null}
          </div>

          {assignments && assignments.length === 0 ? (
            <EmptyState />
          ) : null}

          {assignments && assignments.length > 1 ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              Showing your latest route on the map (
              {primaryAssignment?.route?.name ?? "—"}). Older assignments are
              listed below.
            </p>
          ) : null}

          {assignments?.map((a) => (
            <article
              key={a._id}
              className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800"
            >
              <header className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div>
                  <h3 className="text-sm font-semibold">
                    {a.route?.name ?? "Route"}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {a.stops.filter((s) => s.deliveredAt).length} /{" "}
                    {a.stops.length} delivered
                  </p>
                </div>
                <span
                  className={`rounded-full px-2 py-1 text-xs font-medium ${
                    a.status === "ACTIVE"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                      : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {a.status === "ACTIVE" ? "In progress" : "Assigned"}
                </span>
              </header>
              <ol className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {a.stops.map((s) => {
                  const isDelivery = s.kind === "delivery";
                  const state: "pending" | "visited" | "delivered" =
                    s.deliveredAt
                      ? "delivered"
                      : s.visitedAt
                        ? "visited"
                        : "pending";
                  return (
                    <li
                      key={String(s._id)}
                      className="flex items-start gap-3 p-3"
                    >
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${
                          state === "delivered"
                            ? "bg-emerald-600"
                            : state === "visited"
                              ? "bg-amber-500"
                              : isDelivery
                                ? "bg-emerald-600"
                                : "bg-slate-500"
                        }`}
                      >
                        {isDelivery ? "D" : s.orderIndex + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{s.label}</p>
                        <p className="text-[11px] text-zinc-500">
                          {isDelivery ? "Delivery point" : "Route point"}
                        </p>
                        {s.notes ? (
                          <p className="text-xs text-zinc-500">{s.notes}</p>
                        ) : null}
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {state === "delivered"
                            ? "Delivered"
                            : state === "visited"
                              ? isDelivery
                                ? "Visited — confirm delivery"
                                : "Visited"
                              : "Pending"}
                        </p>
                        {s.proofPhotoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={s.proofPhotoUrl}
                            alt="Delivery proof"
                            className="mt-2 h-16 w-16 rounded-lg border border-zinc-200 object-cover dark:border-zinc-700"
                          />
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          disabled={state !== "pending"}
                          onClick={() => {
                            void markVisited({
                              assignmentId: a._id as Id<"routeAssignments">,
                              routeStopId: s._id as Id<"routeStops">,
                            });
                          }}
                          className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium disabled:opacity-50 dark:border-zinc-700"
                        >
                          Visit
                        </button>
                        {isDelivery ? (
                          <button
                            type="button"
                            disabled={state === "delivered"}
                            onClick={() => {
                              setDeliverTarget({
                                assignmentId: a._id as Id<"routeAssignments">,
                                routeStopId: s._id as Id<"routeStops">,
                                label: s.label,
                              });
                            }}
                            className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                          >
                            Deliver
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </article>
          ))}
        </section>
      </div>

      <DeliverDialog
        open={deliverTarget !== null}
        onClose={() => setDeliverTarget(null)}
        assignmentId={deliverTarget?.assignmentId as Id<"routeAssignments">}
        routeStopId={deliverTarget?.routeStopId as Id<"routeStops">}
        stopLabel={deliverTarget?.label ?? ""}
      />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700">
      <p className="font-medium text-zinc-700 dark:text-zinc-200">
        No tasks assigned
      </p>
      <p className="mt-1 text-xs">
        Your admin will assign a route here. Turn on GPS so they can plan one
        near you.
      </p>
    </div>
  );
}
