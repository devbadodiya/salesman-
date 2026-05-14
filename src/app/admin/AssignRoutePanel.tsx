"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

const RouteEditorMap = dynamic(() => import("@/components/RouteEditorMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-xs text-zinc-500">
      Loading map…
    </div>
  ),
});

type SalesResult = {
  _id: Id<"users">;
  name: string | null;
  email: string | null;
  salesCode: string | null;
};

type DraftStop = { lat: number; lng: number; label: string; notes?: string };

export function AssignRoutePanel() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<SalesResult | null>(null);
  const [routeName, setRouteName] = useState("Route");
  const [routeColor, setRouteColor] = useState("#2563eb");
  const [stops, setStops] = useState<DraftStop[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const results = useQuery(api.admin.searchSales, { q: query }) as
    | SalesResult[]
    | undefined;

  const createRoute = useMutation(api.admin.createRouteAndAssign);

  const totalStops = stops.length;

  const addStop = (lat: number, lng: number) => {
    setStops((prev) => [
      ...prev,
      { lat, lng, label: `Stop ${prev.length + 1}` },
    ]);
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

  const canAssign = useMemo(
    () => selected !== null && totalStops > 0 && routeName.trim().length > 0,
    [selected, totalStops, routeName],
  );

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
          label: s.label.trim() || "Stop",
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

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800">
        <div className="h-[420px] w-full">
          <RouteEditorMap
            stops={stops}
            color={routeColor}
            onAdd={addStop}
            onMove={moveStop}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <span>Tap the map to drop a stop. Drag a pin to move it.</span>
          <span>{totalStops} stop{totalStops === 1 ? "" : "s"}</span>
        </div>
      </div>

      <aside className="space-y-4">
        <section className="space-y-2">
          <label htmlFor="sales-search" className="text-sm font-semibold">
            Search sales by ID, name, or email
          </label>
          <input
            id="sales-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. SL-2044 or alice@…"
            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="max-h-44 overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            {results === undefined ? (
              <p className="px-3 py-2 text-xs text-zinc-500">Loading…</p>
            ) : results.length === 0 ? (
              <p className="px-3 py-2 text-xs text-zinc-500">
                No sales match.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {results.map((r) => {
                  const isSelected = selected?._id === r._id;
                  return (
                    <li key={String(r._id)}>
                      <button
                        type="button"
                        onClick={() => setSelected(isSelected ? null : r)}
                        className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition ${
                          isSelected
                            ? "bg-zinc-50 dark:bg-zinc-900"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                        }`}
                      >
                        <span
                          className={`mt-1 inline-block h-2 w-2 shrink-0 rounded-full ${
                            isSelected ? "bg-zinc-900 dark:bg-zinc-100" : "bg-zinc-300 dark:bg-zinc-700"
                          }`}
                        />
                        <span className="flex-1 min-w-0">
                          <span className="block font-medium">
                            {r.name ?? "—"}
                          </span>
                          <span className="block text-xs text-zinc-500">
                            {r.salesCode ?? "—"} · {r.email ?? "—"}
                          </span>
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
              Assigning to:{" "}
              <span className="font-medium text-zinc-800 dark:text-zinc-200">
                {selected.name ?? selected.salesCode ?? selected.email}
              </span>
            </p>
          ) : null}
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
          <h3 className="text-sm font-semibold">Stops</h3>
          {stops.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Tap the map to add stops in delivery order.
            </p>
          ) : (
            <ol className="space-y-2">
              {stops.map((s, i) => (
                <li
                  key={`${i}-${s.lat}-${s.lng}`}
                  className="rounded-xl border border-zinc-200 p-2 dark:border-zinc-800"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                      {i + 1}
                    </span>
                    <input
                      type="text"
                      value={s.label}
                      onChange={(e) =>
                        updateStop(i, { label: e.target.value })
                      }
                      placeholder={`Stop ${i + 1}`}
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
