"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";

export type StopKind = "waypoint" | "delivery";

export type DraftStop = {
  lat: number;
  lng: number;
  label: string;
  notes?: string;
  kind: StopKind;
};

export type RouteEditorMapProps = {
  stops: DraftStop[];
  color: string;
  placeKind: StopKind;
  onAdd: (lat: number, lng: number, kind: StopKind) => void;
  onMove: (index: number, lat: number, lng: number) => void;
  className?: string;
  focusPoint?: { lat: number; lng: number } | null;
};

const iconCache = new Map<string, L.DivIcon>();

function markerIcon(index: number, kind: StopKind) {
  const key = `${index}|${kind}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const isDelivery = kind === "delivery";
  const bg = isDelivery ? "#16a34a" : "#64748b";
  const inner = isDelivery ? "D" : String(index + 1);
  const html = `<div style="background:${bg};color:white;border:2px solid white;border-radius:9999px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:${isDelivery ? "11px" : "12px"};font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.35)">${inner}</div>`;
  const icon = L.divIcon({
    html,
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
  if (iconCache.size > 128) iconCache.clear();
  iconCache.set(key, icon);
  return icon;
}

function ClickHandler({
  placeKind,
  onAdd,
}: {
  placeKind: StopKind;
  onAdd: (lat: number, lng: number, kind: StopKind) => void;
}) {
  useMapEvents({
    click(e) {
      onAdd(e.latlng.lat, e.latlng.lng, placeKind);
    },
  });
  return null;
}

function MapResizeFix() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const parent = el.parentElement;
    const bump = () => map.invalidateSize({ animate: false });
    const ro = new ResizeObserver(bump);
    if (parent) ro.observe(parent);
    ro.observe(el);
    const timeouts = [0, 50, 150, 400].map((ms) => window.setTimeout(bump, ms));
    return () => {
      ro.disconnect();
      timeouts.forEach(clearTimeout);
    };
  }, [map]);
  return null;
}

function PanToNewStop({ stops }: { stops: DraftStop[] }) {
  const map = useMap();
  const prevLen = useRef(0);
  useEffect(() => {
    if (stops.length > prevLen.current && stops.length > 0) {
      const last = stops[stops.length - 1];
      const zoom = Math.max(map.getZoom(), 14);
      map.setView([last.lat, last.lng], zoom, { animate: true });
    }
    prevLen.current = stops.length;
  }, [map, stops]);
  return null;
}

function FlyToFocus({
  focusPoint,
  hasStops,
}: {
  focusPoint: { lat: number; lng: number } | null | undefined;
  hasStops: boolean;
}) {
  const map = useMap();
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    if (hasStops) {
      lastKey.current = null;
      return;
    }
    if (!focusPoint) {
      lastKey.current = null;
      return;
    }
    const key = `${focusPoint.lat.toFixed(5)},${focusPoint.lng.toFixed(5)}`;
    if (key === lastKey.current) return;
    lastKey.current = key;
    map.setView([focusPoint.lat, focusPoint.lng], 14, { animate: true });
  }, [map, focusPoint, hasStops]);
  return null;
}

function FitRouteControl({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();
  const fit = useCallback(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds.pad(0.2), { animate: true });
  }, [map, points]);

  if (points.length < 2) return null;

  return (
    <div className="leaflet-top leaflet-right" style={{ marginTop: 8, marginRight: 8 }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          fit();
        }}
        className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-800 shadow-md hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100"
      >
        Fit route
      </button>
    </div>
  );
}

export default function RouteEditorMap({
  stops,
  color,
  placeKind,
  onAdd,
  onMove,
  className,
  focusPoint,
}: RouteEditorMapProps) {
  const positions = useMemo(
    () => stops.map((s) => [s.lat, s.lng] as [number, number]),
    [stops],
  );

  const points = useMemo(
    () => stops.map((s) => ({ lat: s.lat, lng: s.lng })),
    [stops],
  );

  const center = positions[0] ?? [20.5937, 78.9629];
  const initialZoom = positions.length === 0 ? 4 : 14;
  const hasStops = stops.length > 0;

  return (
    <div
      className={className}
      style={{ height: "100%", width: "100%", minHeight: 0 }}
    >
      <MapContainer
        center={center}
        zoom={initialZoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%", minHeight: 0, zIndex: 0 }}
      >
        <MapResizeFix />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler placeKind={placeKind} onAdd={onAdd} />
        <PanToNewStop stops={stops} />
        <FlyToFocus focusPoint={focusPoint} hasStops={hasStops} />
        <FitRouteControl points={points} />
        {positions.length >= 2 ? (
          <Polyline
            positions={positions}
            pathOptions={{ color, weight: 4, opacity: 0.6 }}
          />
        ) : null}
        {stops.map((s, i) => (
          <Marker
            key={`${i}-${s.kind}-${s.lat}-${s.lng}`}
            position={[s.lat, s.lng]}
            icon={markerIcon(i, s.kind)}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const m = e.target as L.Marker;
                const ll = m.getLatLng();
                onMove(i, ll.lat, ll.lng);
              },
            }}
          />
        ))}
      </MapContainer>
    </div>
  );
}

