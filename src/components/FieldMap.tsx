"use client";

import { useEffect, useMemo, useRef } from "react";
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

export type StopKind = "waypoint" | "delivery";

export type MapStop = {
  _id: string;
  lat: number;
  lng: number;
  label: string;
  orderIndex: number;
  kind: StopKind;
  visitedAt: number | null;
  deliveredAt: number | null;
};

export type FieldMapProps = {
  me: { lat: number; lng: number; accuracy: number | null } | null;
  stops: MapStop[];
  routeColor?: string;
  heading?: number | null;
  className?: string;
};

const iconCache = new Map<string, L.DivIcon>();

function stopIcon(
  orderIndex: number,
  kind: StopKind,
  state: "pending" | "visited" | "delivered",
) {
  const key = `${orderIndex}|${kind}|${state}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const isDelivery = kind === "delivery";
  let bg = isDelivery ? "#16a34a" : "#64748b";
  if (state === "delivered") bg = "#16a34a";
  else if (state === "visited") bg = "#f59e0b";
  else if (isDelivery) bg = "#16a34a";
  const inner = isDelivery ? "D" : String(orderIndex + 1);
  const html = `<div style="background:${bg};color:white;border:2px solid white;border-radius:9999px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,.35)">${inner}</div>`;
  const icon = L.divIcon({
    html,
    className: "",
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
  if (iconCache.size > 128) iconCache.clear();
  iconCache.set(key, icon);
  return icon;
}

const meIcon = (heading: number | null) => {
  const arrow =
    typeof heading === "number"
      ? `<div style="position:absolute;top:-10px;left:50%;transform:translate(-50%,0) rotate(${heading}deg);transform-origin:50% 18px;">
           <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:10px solid #2563eb;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35));"></div>
         </div>`
      : "";
  const html = `<div style="position:relative;width:22px;height:22px;">
    ${arrow.replace(/motion-div/g, "div")}
    <div style="position:absolute;inset:0;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.18),0 2px 6px rgba(0,0,0,.35);"></div>
  </div>`;
  return L.divIcon({
    html,
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
};

function FitOnce({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current) return;
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 15, { animate: false });
    } else {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds.pad(0.25), { animate: false });
    }
    fitted.current = true;
  }, [map, points]);
  return null;
}

export default function FieldMap({
  me,
  stops,
  routeColor = "#2563eb",
  heading = null,
  className,
}: FieldMapProps) {
  const sortedStops = useMemo(
    () => [...stops].sort((a, b) => a.orderIndex - b.orderIndex),
    [stops],
  );

  const points = useMemo(() => {
    const all: { lat: number; lng: number }[] = sortedStops.map((s) => ({
      lat: s.lat,
      lng: s.lng,
    }));
    if (me) all.push({ lat: me.lat, lng: me.lng });
    return all;
  }, [me, sortedStops]);

  const center = points[0] ?? { lat: 20.5937, lng: 78.9629 };
  const initialZoom = points.length === 0 ? 4 : 13;
  const polyline = useMemo(
    () => sortedStops.map((s) => [s.lat, s.lng] as [number, number]),
    [sortedStops],
  );
  const meMarkerRef = useRef<L.Marker | null>(null);
  useEffect(() => {
    if (me && meMarkerRef.current) {
      meMarkerRef.current.setLatLng([me.lat, me.lng]);
      meMarkerRef.current.setIcon(meIcon(heading));
    }
  }, [me, heading]);

  return (
    <div
      className={className}
      style={{ height: "100%", width: "100%", minHeight: 0 }}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={initialZoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%", minHeight: 0 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitOnce points={points} />
        {polyline.length >= 2 ? (
          <Polyline
            positions={polyline}
            pathOptions={{ color: routeColor, weight: 4, opacity: 0.6 }}
          />
        ) : null}
        {sortedStops.map((s) => {
          const state: "pending" | "visited" | "delivered" =
            s.deliveredAt
              ? "delivered"
              : s.visitedAt
                ? "visited"
                : "pending";
          return (
            <Marker
              key={s._id}
              position={[s.lat, s.lng]}
              icon={stopIcon(s.orderIndex, s.kind, state)}
            >
              <Popup>
                <div className="text-sm">
                  <div className="font-medium">
                    {s.orderIndex + 1}. {s.label}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {s.kind === "delivery" ? "Delivery" : "Route point"} ·{" "}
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
        {me && me.accuracy !== null && me.accuracy > 0 ? (
          <Circle
            center={[me.lat, me.lng]}
            radius={Math.min(me.accuracy, 250)}
            pathOptions={{
              color: "#2563eb",
              weight: 1,
              opacity: 0.4,
              fillColor: "#2563eb",
              fillOpacity: 0.08,
            }}
          />
        ) : null}
        {me ? (
          <Marker
            ref={(el) => {
              meMarkerRef.current = el;
            }}
            position={[me.lat, me.lng]}
            icon={meIcon(heading)}
            keyboard={false}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-medium">You</div>
                {me.accuracy !== null ? (
                  <div className="text-xs text-zinc-500">
                    ±{Math.round(me.accuracy)} m
                  </div>
                ) : null}
              </div>
            </Popup>
          </Marker>
        ) : null}
      </MapContainer>
    </div>
  );
}
