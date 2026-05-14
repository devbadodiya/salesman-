"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { TimeAgo } from "@/components/TimeAgo";

const AdminTrackingMap = dynamic(
  () => import("@/components/AdminTrackingMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-xs text-zinc-500">
        Loading map…
      </div>
    ),
  },
);

const FRESH_WINDOW_MS = 45_000;
const FRESH_POLL_MS = 20_000;

export function TrackingPanel() {
  const data = useQuery(api.admin.salesPositions, {});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [nowBucket, setNowBucket] = useState(() =>
    Math.floor(Date.now() / FRESH_POLL_MS),
  );

  useEffect(() => {
    const t = setInterval(
      () => setNowBucket(Math.floor(Date.now() / FRESH_POLL_MS)),
      FRESH_POLL_MS,
    );
    return () => clearInterval(t);
  }, []);

  const withLocation = useMemo(
    () => (data ?? []).filter((s) => s.lastLocation !== null),
    [data],
  );

  const mapSales = useMemo(
    () => {
      const now = nowBucket * FRESH_POLL_MS;
      return withLocation.map((s) => ({
        _id: String(s._id),
        name: s.name,
        email: s.email,
        salesCode: s.salesCode,
        lat: s.lastLocation!.lat,
        lng: s.lastLocation!.lng,
        accuracy: s.lastLocation!.accuracy,
        heading: s.lastLocation!.heading ?? null,
        speed: s.lastLocation!.speed ?? null,
        updatedAt: s.lastLocation!.updatedAt,
        fresh: now - s.lastLocation!.updatedAt < FRESH_WINDOW_MS,
        routeName: s.activeAssignment?.routeName ?? null,
        routeColor: s.activeAssignment?.routeColor ?? null,
        deliveredStops: s.activeAssignment?.deliveredStops ?? 0,
        totalStops: s.activeAssignment?.totalStops ?? 0,
        routeStops: (s.activeAssignment?.stops ?? []).map((rs) => ({
          _id: String(rs._id),
          lat: rs.lat,
          lng: rs.lng,
          label: rs.label,
          orderIndex: rs.orderIndex,
          visited: rs.visited,
          delivered: rs.delivered,
        })),
      }));
    },
    [withLocation, nowBucket],
  );

  const liveCount = mapSales.filter((s) => s.fresh).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div className="h-[420px] w-full">
          <AdminTrackingMap sales={mapSales} selectedId={selectedId} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <span className="flex items-center gap-2">
            <span className="relative inline-flex h-2 w-2">
              <span className="absolute inset-0 inline-flex animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {liveCount} live · {mapSales.length} on map
            {data ? ` · ${data.length} total` : ""}
          </span>
          {selectedId ? (
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="rounded-lg border border-zinc-200 px-2 py-1 text-xs font-medium dark:border-zinc-700"
            >
              Clear selection
            </button>
          ) : (
            <span>Auto-refreshes</span>
          )}
        </div>
      </div>

      <aside className="space-y-2">
        <h3 className="text-sm font-semibold">Sales team</h3>
        {data === undefined ? (
          <p className="text-sm text-zinc-500">Loading…</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No sales accounts yet. Ask them to sign up at <code>/login</code>.
          </p>
        ) : (
          <ul className="space-y-2">
            {data.map((s) => {
              const online = s.lastLocation !== null;
              const now = nowBucket * FRESH_POLL_MS;
              const fresh =
                online && now - s.lastLocation!.updatedAt < FRESH_WINDOW_MS;
              const isSelected = selectedId === String(s._id);
              return (
                <li key={String(s._id)}>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedId(isSelected ? null : String(s._id))
                    }
                    disabled={!online}
                    className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2 text-left transition ${
                      isSelected
                        ? "border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-900"
                        : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/50"
                    } ${!online ? "opacity-70" : ""}`}
                  >
                    <span className="relative mt-1 inline-flex h-2 w-2 shrink-0">
                      {fresh ? (
                        <span className="absolute inset-0 inline-flex animate-ping rounded-full bg-emerald-400 opacity-60" />
                      ) : null}
                      <span
                        className={`relative inline-flex h-2 w-2 rounded-full ${
                          fresh
                            ? "bg-emerald-500"
                            : online
                              ? "bg-amber-500"
                              : "bg-zinc-400"
                        }`}
                      />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium">
                        {s.name ?? "—"}
                      </span>
                      <span className="block text-xs text-zinc-500">
                        {s.salesCode ?? "—"} · {s.email ?? "—"}
                      </span>
                      <span className="mt-1 block text-xs text-zinc-500">
                        {online ? (
                          <TimeAgo
                            ts={s.lastLocation!.updatedAt}
                            prefix={fresh ? "Live · " : ""}
                          />
                        ) : (
                          "No location yet"
                        )}
                        {s.activeAssignment
                          ? ` · ${s.activeAssignment.deliveredStops}/${s.activeAssignment.totalStops} delivered`
                          : ""}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
