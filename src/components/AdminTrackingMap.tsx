"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import { TimeAgo } from "@/components/TimeAgo";

export type RouteStopMarker = {
  _id: string;
  lat: number;
  lng: number;
  label: string;
  orderIndex: number;
  visited: boolean;
  delivered: boolean;
};

export type SalesMarker = {
  _id: string;
  name: string | null;
  salesCode: string | null;
  email: string | null;
  lat: number;
  lng: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
  updatedAt: number;
  fresh: boolean;
  routeName: string | null;
  routeColor: string | null;
  deliveredStops: number;
  totalStops: number;
  routeStops: RouteStopMarker[];
};

export type AdminTrackingMapProps = {
  sales: SalesMarker[];
  selectedId?: string | null;
  className?: string;
};

const iconCache = new Map<string, L.DivIcon>();

const salesIcon = (initial: string, heading: number | null, fresh: boolean) => {
  const headingKey =
    typeof heading === "number" ? Math.round(heading).toString() : "x";
  const key = `${initial}|${headingKey}|${fresh ? 1 : 0}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const color = fresh ? "#2563eb" : "#71717a";
  const pulse = fresh
    ? `<span style="position:absolute;inset:-6px;border-radius:9999px;background:${color};opacity:.25;animation:rt-pulse 1.6s ease-out infinite;"></span>`
    : "";
  const arrow =
    typeof heading === "number"
      ? `<div style="position:absolute;top:-12px;left:50%;transform:translate(-50%,0) rotate(${heading}deg);transform-origin:50% 22px;">
           <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:11px solid ${color};filter:drop-shadow(0 1px 1px rgba(0,0,0,.35));"></div>
         </div>`
      : "";
  const html = `<div style="position:relative;width:30px;height:30px;">
    ${pulse}
    ${arrow}
    <div style="position:absolute;inset:0;background:${color};color:white;border:2px solid white;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.35);">${initial}</div>
  </div>`;
  const icon = L.divIcon({
    html,
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
  if (iconCache.size > 256) iconCache.clear();
  iconCache.set(key, icon);
  return icon;
};

const stopDotCache: Record<"pending" | "visited" | "delivered", L.DivIcon | null> = {
  pending: null,
  visited: null,
  delivered: null,
};

const stopDot = (state: "pending" | "visited" | "delivered") => {
  const cached = stopDotCache[state];
  if (cached) return cached;
  const bg =
    state === "delivered"
      ? "#16a34a"
      : state === "visited"
        ? "#f59e0b"
        : "#94a3b8";
  const html = `<div style="background:${bg};color:white;border:2px solid white;border-radius:9999px;width:18px;height:18px;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.3)">●</div>`;
  const icon = L.divIcon({
    html,
    className: "",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
  stopDotCache[state] = icon;
  return icon;
};

function ViewController({
  points,
  selected,
}: {
  points: { lat: number; lng: number }[];
  selected?: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const fitted = useRef(false);
  const lastSelectedKey = useRef<string | null>(null);
  useEffect(() => {
    if (selected) {
      const key = `${selected.lat.toFixed(5)},${selected.lng.toFixed(5)}`;
      if (key !== lastSelectedKey.current) {
        lastSelectedKey.current = key;
        map.setView([selected.lat, selected.lng], 15, { animate: true });
      } else {
        map.panTo([selected.lat, selected.lng], { animate: true });
      }
      return;
    }
    lastSelectedKey.current = null;
    if (fitted.current) return;
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13, { animate: false });
    } else {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds.pad(0.25), { animate: false });
    }
    fitted.current = true;
  }, [map, points, selected]);
  return null;
}

function AdminTrackingMapImpl({
  sales,
  selectedId,
  className,
}: AdminTrackingMapProps) {
  const points = useMemo(
    () => sales.map((s) => ({ lat: s.lat, lng: s.lng })),
    [sales],
  );
  const selectedSales = useMemo(() => {
    if (!selectedId) return null;
    return sales.find((x) => x._id === selectedId) ?? null;
  }, [sales, selectedId]);
  const selectedPoint = selectedSales
    ? { lat: selectedSales.lat, lng: selectedSales.lng }
    : null;

  const center = points[0] ?? { lat: 20.5937, lng: 78.9629 };
  const initialZoom = points.length === 0 ? 4 : 12;

  return (
    <div className={className} style={{ height: "100%", width: "100%" }}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={initialZoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ViewController points={points} selected={selectedPoint} />

        {selectedSales && selectedSales.routeStops.length >= 2 ? (
          <Polyline
            positions={selectedSales.routeStops.map(
              (s) => [s.lat, s.lng] as [number, number],
            )}
            pathOptions={{
              color: selectedSales.routeColor ?? "#2563eb",
              weight: 4,
              opacity: 0.55,
            }}
          />
        ) : null}

        {selectedSales?.routeStops.map((s) => {
          const state: "pending" | "visited" | "delivered" = s.delivered
            ? "delivered"
            : s.visited
              ? "visited"
              : "pending";
          return (
            <Marker
              key={s._id}
              position={[s.lat, s.lng]}
              icon={stopDot(state)}
            >
              <Popup>
                <div className="text-sm">
                  <div className="font-medium">
                    {s.orderIndex + 1}. {s.label}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {state === "delivered"
                      ? "Delivered"
                      : state === "visited"
                        ? "Visited"
                        : "Pending"}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {sales.map((s) => {
          const initial = (s.name?.[0] ?? s.salesCode?.[0] ?? "?").toUpperCase();
          const headingBucket =
            typeof s.heading === "number" ? Math.round(s.heading / 5) * 5 : null;
          return (
            <Marker
              key={s._id}
              position={[s.lat, s.lng]}
              icon={salesIcon(initial, headingBucket, s.fresh)}
            >
              {s.accuracy !== null && s.accuracy > 0 ? (
                <Circle
                  center={[s.lat, s.lng]}
                  radius={Math.min(s.accuracy, 250)}
                  pathOptions={{
                    color: "#2563eb",
                    weight: 1,
                    opacity: 0.35,
                    fillColor: "#2563eb",
                    fillOpacity: 0.06,
                  }}
                />
              ) : null}
              <Popup>
                <div className="text-sm">
                  <div className="font-semibold">{s.name ?? "—"}</div>
                  <div className="text-xs text-zinc-500">
                    {s.salesCode ?? "—"} · {s.email ?? "—"}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {s.routeName
                      ? `${s.routeName} · ${s.deliveredStops}/${s.totalStops} delivered`
                      : "No active route"}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    <TimeAgo ts={s.updatedAt} prefix={s.fresh ? "Live · " : ""} />
                    {s.accuracy !== null
                      ? ` · ±${Math.round(s.accuracy)} m`
                      : ""}
                    {s.speed !== null && s.speed > 0.3
                      ? ` · ${Math.round(s.speed * 3.6)} km/h`
                      : ""}
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}

const AdminTrackingMap = memo(AdminTrackingMapImpl);
export default AdminTrackingMap;
