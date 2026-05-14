"use client";

import { useEffect, useMemo } from "react";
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
};

const stopIcon = (index: number) => {
  const html = `<div style="background:#2563eb;color:white;border:2px solid white;border-radius:9999px;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,.35)">${index + 1}</div>`;
  return L.divIcon({
    html,
    className: "",
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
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

function FitOnFirst({ points }: { points: { lat: number; lng: number }[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 14, { animate: true });
      return;
    }
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds.pad(0.25), { animate: true });
  }, [map, points.length]); // intentionally on length to avoid jumping on edits
  return null;
}

export default function RouteEditorMap({
  stops,
  color,
  onAdd,
  onMove,
  className,
}: RouteEditorMapProps) {
  const positions = useMemo(
    () => stops.map((s) => [s.lat, s.lng] as [number, number]),
    [stops],
  );

  const center = positions[0] ?? [20.5937, 78.9629];
  const initialZoom = positions.length === 0 ? 4 : 13;

  return (
    <div className={className}>
      <MapContainer
        center={center}
        zoom={initialZoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onAdd={onAdd} />
        <FitOnFirst points={stops.map((s) => ({ lat: s.lat, lng: s.lng }))} />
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
