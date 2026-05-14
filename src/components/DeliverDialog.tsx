"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

type Props = {
  open: boolean;
  onClose: () => void;
  assignmentId: Id<"routeAssignments">;
  routeStopId: Id<"routeStops">;
  stopLabel: string;
};

export function DeliverDialog({
  open,
  onClose,
  assignmentId,
  routeStopId,
  stopLabel,
}: Props) {
  const generateUploadUrl = useMutation(api.files.generateUploadUrl);
  const markDelivered = useMutation(api.assignments.markStopDelivered);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setSubmitting(false);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const submit = async (skipPhoto = false) => {
    setSubmitting(true);
    setError(null);
    try {
      let storageId: Id<"_storage"> | undefined;
      if (!skipPhoto && file) {
        const uploadUrl = await generateUploadUrl({});
        const res = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": file.type || "image/jpeg" },
          body: file,
        });
        if (!res.ok) throw new Error(`Upload failed (${res.status})`);
        const json = (await res.json()) as { storageId: Id<"_storage"> };
        storageId = json.storageId;
      }
      await markDelivered({
        assignmentId,
        routeStopId,
        ...(storageId ? { proofPhotoStorageId: storageId } : {}),
      });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save delivery.");
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl sm:rounded-3xl dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">Confirm delivery</p>
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {stopLabel}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-800"
            aria-label="Close"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-4 py-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Take a quick photo of the delivery as proof. The dealer will see it
            alongside this stop.
          </p>

          <div className="mt-3 overflow-hidden rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Delivery proof preview"
                className="max-h-72 w-full object-contain"
              />
            ) : (
              <div className="flex h-40 items-center justify-center text-xs text-zinc-500">
                No photo yet
              </div>
            )}
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
            }}
          />

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => inputRef.current?.click()}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              {file ? "Retake" : "Take photo"}
            </button>
            <button
              type="button"
              disabled={submitting || !file}
              onClick={() => void submit(false)}
              className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Saving…" : "Confirm with photo"}
            </button>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void submit(true)}
            className="mt-2 w-full rounded-xl px-3 py-2 text-xs text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:hover:bg-zinc-800"
          >
            Mark delivered without photo
          </button>

          {error ? (
            <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
              {error}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
