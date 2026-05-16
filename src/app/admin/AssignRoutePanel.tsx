"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { DraftStop, StopKind } from "@/components/RouteEditorMap";

const RouteEditorMap = dynamic(() => import("@/components/RouteEditorMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[200px] items-center justify-center text-xs text-zinc-500">
      Loading map…
    </div>
  ),
});

type SalesRow = {
  _id: Id<"users">;
  name: string | null;
  email: string | null;
  salesCode: string | null;
  lastLocation: { lat: number; lng: number } | null;
};

export function AssignRoutePanel() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const viewer = useQuery(api.users.viewer, isAuthenticated ? {} : "skip");

  const canListSales =
    !authLoading &&
    isAuthenticated &&
    viewer !== undefined &&
    viewer !== null &&
    viewer.role === "ADMIN";

  const allSales = useQuery(
    api.admin.listSalesUsers,
    canListSales ? {} : "skip",
  );

  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SalesRow | null>(null);
  const [routeName, setRouteName] = useState("Route");
  const [routeColor, setRouteColor] = useState("#2563eb");
  const [stops, setStops] = useState<DraftStop[]>([]);
  const [placeKind, setPlaceKind] = useState<StopKind>("delivery");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const createRoute = useMutation(api.admin.createRouteAndAssign);

  const totalStops = stops.length;

  const filteredSales = useMemo(() => {
    if (!allSales) return null;
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) return allSales.slice(0, 20);
    return allSales
      .filter((u) => {
        const code = (u.salesCode ?? "").toLowerCase();
        const name = (u.name ?? "").toLowerCase();
        const email = (u.email ?? "").toLowerCase();
        return (
          code.includes(needle) ||
          name.includes(needle) ||
          email.includes(needle)
        );
      })
      .slice(0, 20);
  }, [allSales, query]);

  const addStop = (lat: number, lng: number, kind: StopKind) => {
    setStops((prev) => {
      const n =
        prev.filter((s) => s.kind === kind).length + 1;
      const label =
        kind === "delivery" ? `Delivery ${n}` : `Route point ${n}`;
      return [...prev, { lat, lng, label, kind }];
    });
  };

  const moveStop = (index: number, lat: number, lng: number) => {
    setStops((prev) =>
      prev.map((s, i) => (i === index ? { ...s, lat, lng } : s)),
    );
  };

  const updateStop = (index: number, patch: Partial<DraftStop>) => {
    setStops((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    );
  };

  const removeStop = (index: number) => {
    setStops((prev) => prev.filter((_, i) => i !== index));
  };

  const moveBy = (index: number, delta: -1 | 1) => {
    setStops((prev) => {
      const next = prev.slice();
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const deliveryCount = useMemo(
    () => stops.filter((s) => s.kind === "delivery").length,
    [stops],
  );
  const waypointCount = stops.length - deliveryCount;

  const canAssign = useMemo(
    () =>
      selected !== null &&
      totalStops > 0 &&
      deliveryCount > 0 &&
      routeName.trim().length > 0,
    [selected, totalStops, deliveryCount, routeName],
  );

  const pickSales = (row: SalesRow) => {
    setSelected((prev) => (prev?._id === row._id ? null : row));
    setOkMessage(null);
    setError(null);
  };

  const onAssign = async () => {
    if (!canAssign || !selected) return;
    setError(null);
    setOkMessage(null);
    setPending(true);
    try {
      await createRoute({
        name: routeName.trim(),
        color: routeColor,
        userId: selected._id,
        stops: stops.map((s) => ({
          lat: s.lat,
          lng: s.lng,
          label: s.label.trim() || (s.kind === "delivery" ? "Delivery" : "Route point"),
          kind: s.kind,
          notes: s.notes?.trim() || undefined,
        })),
      });
      setOkMessage(
        `Assigned ${totalStops} stop${totalStops === 1 ? "" : "s"} to ${
          selected.name ?? selected.salesCode ?? "sales"
        }.`,
      );
      setStops([]);
      setRouteName("Route");
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Could not assign.";
      setError(raw.replace(/^\[Request ID:[^\]]+\]\s*/i, "").trim());
    } finally {
      setPending(false);
    }
  };

  const listLoading = canListSales && allSales === undefined;
  const listEmpty = canListSales && allSales !== undefined && allSales.length === 0;

  const focusPoint =
    selected && stops.length === 0 && selected.lastLocation
      ? selected.lastLocation
      : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/60">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Next tap adds:
          </span>
          <div
            role="group"
            className="flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700"
          >
            <button
              type="button"
              onClick={() => setPlaceKind("waypoint")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                placeKind === "waypoint"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              Route point
            </button>
            <button
              type="button"
              onClick={() => setPlaceKind("delivery")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                placeKind === "delivery"
                  ? "bg-emerald-600 text-white"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              Delivery
            </button>
          </div>
          <span className="text-[11px] text-zinc-500">
            Gray = route · Green D = delivery
          </span>
        </div>
        <div className="h-[380px] w-full min-h-[280px]">
          <RouteEditorMap
            className="h-full w-full min-h-0"
            stops={stops}
            color={routeColor}
            placeKind={placeKind}
            onAdd={addStop}
            onMove={moveStop}
            focusPoint={focusPoint}
          />
        </div>
        <div className="flex flex-col gap-1 border-t border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <div className="flex items-center justify-between gap-3">
            <span>
              Pick type above, tap map for each point. Use Fit route for long
              routes. Drag pins to adjust.
            </span>
            <span>
              {waypointCount} route · {deliveryCount} delivery
            </span>
          </div>
          {selected && !selected.lastLocation && stops.length === 0 ? (
            <p className="text-zinc-500">
              No recent GPS for this rep — zoom the map and tap where stops
              should go.
            </p>
          ) : null}
          {deliveryCount === 0 && totalStops > 0 ? (
            <p className="text-amber-700 dark:text-amber-400">
              Add at least one delivery point before assigning.
            </p>
          ) : null}
        </div>
      </div>

      <aside className="space-y-4">
        <section className="space-y-2">
          <label htmlFor="sales-search" className="text-sm font-semibold">
            Sales team
          </label>
          <input
            id="sales-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by ID, name, or email…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="max-h-44 overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            {!canListSales ? (
              <p className="px-3 py-2 text-xs text-zinc-500">Loading…</p>
            ) : listLoading ? (
              <p className="px-3 py-2 text-xs text-zinc-500">Loading sales…</p>
            ) : listEmpty ? (
              <p className="px-3 py-2 text-xs text-zinc-500">
                No sales accounts yet. Ask reps to sign up at{" "}
                <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">
                  /login
                </code>
                .
              </p>
            ) : filteredSales && filteredSales.length === 0 ? (
              <p className="px-3 py-2 text-xs text-zinc-500">No sales match.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {filteredSales!.map((r) => {
                  const isSelected = selected?._id === r._id;
                  return (
                    <li key={String(r._id)}>
                      <button
                        type="button"
                        onClick={() => pickSales(r)}
                        className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition ${
                          isSelected
                            ? "bg-zinc-50 dark:bg-zinc-900"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                        }`}
                      >
                        <span
                          className={`mt-1 inline-block h-2 w-2 shrink-0 rounded-full ${
                            isSelected
                              ? "bg-zinc-900 dark:bg-zinc-100"
                              : "bg-zinc-300 dark:bg-zinc-700"
                          }`}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">
                            {r.name ?? "—"}
                          </span>
                          <span className="block text-xs text-zinc-500">
                            {r.salesCode ?? "—"} · {r.email ?? "—"}
                          </span>
                          {r.lastLocation ? (
                            <span className="mt-0.5 block text-[11px] text-emerald-600 dark:text-emerald-400">
                              Last GPS on map
                            </span>
                          ) : (
                            <span className="mt-0.5 block text-[11px] text-zinc-400">
                              No GPS yet
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {selected ? (
            <p className="text-xs text-zinc-500">
              Assigning route to{" "}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {selected.name ?? selected.salesCode ?? selected.email}
              </span>
              . Add stops on the map, then press Assign below.
            </p>
          ) : (
            <p className="text-xs text-zinc-500">
              Select a salesperson, then tap the map to build their route.
            </p>
          )}
        </section>

        <section className="space-y-2">
          <label htmlFor="route-name" className="text-sm font-semibold">
            Route details
          </label>
          <input
            id="route-name"
            type="text"
            value={routeName}
            onChange={(e) => setRouteName(e.target.value)}
            placeholder="Route name"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="flex items-center gap-2">
            <label htmlFor="route-color" className="text-xs text-zinc-500">
              Color
            </label>
            <input
              id="route-color"
              type="color"
              value={routeColor}
              onChange={(e) => setRouteColor(e.target.value)}
              className="h-9 w-12 rounded border border-zinc-200 dark:border-zinc-700"
            />
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Route points (in order)</h3>
          {stops.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Choose Route point or Delivery above, then tap the map for each
              location.
            </p>
          ) : (
            <ol className="space-y-2">
              {stops.map((s, i) => (
                <li
                  key={`${i}-${s.kind}-${s.lat}-${s.lng}`}
                  className="rounded-xl border border-zinc-200 p-2 dark:border-zinc-800"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${
                        s.kind === "delivery" ? "bg-emerald-600" : "bg-slate-500"
                      }`}
                    >
                      {s.kind === "delivery" ? "D" : i + 1}
                    </span>
                    <select
                      value={s.kind}
                      onChange={(e) =>
                        updateStop(i, {
                          kind: e.target.value as StopKind,
                        })
                      }
                      className="shrink-0 rounded-lg border border-zinc-200 bg-white px-1.5 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
                      aria-label="Point type"
                    >
                      <option value="waypoint">Route</option>
                      <option value="delivery">Delivery</option>
                    </select>
                    <input
                      type="text"
                      value={s.label}
                      onChange={(e) =>
                        updateStop(i, { label: e.target.value })
                      }
                      placeholder={
                        s.kind === "delivery" ? "Delivery name" : "Route point"
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
                    />
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        title="Move up"
                        onClick={() => moveBy(i, -1)}
                        className="rounded px-1.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        title="Move down"
                        onClick={() => moveBy(i, +1)}
                        className="rounded px-1.5 py-1 text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        title="Remove"
                        onClick={() => removeStop(i)}
                        className="rounded px-1.5 py-1 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/40"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 pl-8 text-xs text-zinc-500">
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        ) : null}
        {okMessage ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
            {okMessage}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void onAssign()}
          disabled={!canAssign || pending}
          className="flex w-full items-center justify-center rounded-xl bg-zinc-900 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          {pending
            ? "Assigning…"
            : selected
              ? `Assign ${totalStops} stop${totalStops === 1 ? "" : "s"} to ${
                  selected.name ?? selected.salesCode ?? "sales"
                }`
              : "Select a sales user"}
        </button>
      </aside>
    </div>
  );
}
