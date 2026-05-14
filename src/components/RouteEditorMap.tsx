"use client";

import { useEffect, useMemo, useRef } from "react";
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

export type DraftStop = {
  lat: number;
  lng: number;
  label: string;
  notes?: string;
};

export type RouteEditorMapProps = {
  stops: DraftStop[];
  color: string;
  onAdd: (lat: number, lng: number) => void;
  onMove: (index: number, lat: number, lng: number) => void;
  className?: string;
  /** When there are no draft stops yet, center the map here (e.g. selected salesperson). */
  focusPoint?: { lat: number; lng: number } | null;
};

const stopIconCache = new Map<number, L.DivIcon>();

const stopIcon = (index: number) => {
  const cached = stopIconCache.get(index);
  if (cached) return cached;
  const html = `<div style="background:#2563eb;color:white;border:2px solid white;border-radius:9999px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.35)">${index + 1}</div>`;
  const icon = L.divIcon({
    html,
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
  if (stopIconCache.size > 64) stopIconCache.clear();
  stopIconCache.set(index, icon);
  return icon;
};

function ClickHandler({
  onAdd,
}: {
  onAdd: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      onAdd(e.latlng.lat, e.latlng.lng);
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

function FitOnFirst({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();
  const prevLen = useRef(0);
  useEffect(() => {
    if (points.length === 0) {
      prevLen.current = 0;
      return;
    }
    if (points.length === 1) {
      if (prevLen.current !== 1) {
        map.setView([points[0].lat, points[0].lng], 14, { animate: true });
      }
      prevLen.current = 1;
      return;
    }
    if (points.length !== prevLen.current) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds.pad(0.25), { animate: true });
      prevLen.current = points.length;
    }
  }, [map, points]);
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

export default function RouteEditorMap({
  stops,
  color,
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
  const initialZoom = positions.length === 0 ? 4 : 13;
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
        <ClickHandler onAdd={onAdd} />
        <FitOnFirst points={points} />
        <FlyToFocus focusPoint={focusPoint} hasStops={hasStops} />
        {positions.length >= 2 ? (
          <Polyline
            positions={positions}
            pathOptions={{ color, weight: 4, opacity: 0.6 }}
          />
        ) : null}
        {stops.map((s, i) => (
          <Marker
            key={`${i}-${s.lat}-${s.lng}`}
            position={[s.lat, s.lng]}
            icon={stopIcon(i)}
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
