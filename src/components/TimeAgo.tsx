"use client";

import { useEffect, useState } from "react";

function format(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const s = Math.floor(diff / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function pickInterval(ts: number): number {
  const ageSec = Math.max(0, (Date.now() - ts) / 1000);
  if (ageSec < 60) return 5_000;
  if (ageSec < 3_600) return 30_000;
  return 60_000;
}

export function TimeAgo({
  ts,
  prefix,
  className,
}: {
  ts: number;
  prefix?: string;
  className?: string;
}) {
  const [, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((n) => n + 1), pickInterval(ts));
    return () => clearInterval(id);
  }, [ts]);
  return (
    <span className={className}>
      {prefix ?? ""}
      {format(ts)}
    </span>
  );
}

export function formatTimeAgo(ts: number): string {
  return format(ts);
}
