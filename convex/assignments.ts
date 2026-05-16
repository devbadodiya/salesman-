import { v } from "convex/values";
import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";

/**
 * Return active route assignments for the signed-in sales user, with the
 * route, stops, and per-stop progress hydrated (including proof photo URLs).
 */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];

    const assignments = await ctx.db
      .query("routeAssignments")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    const active = assignments.filter(
      (a) => a.status === "ASSIGNED" || a.status === "ACTIVE",
    );

    const hydrated = await Promise.all(
      active.map(async (a) => {
        const route = await ctx.db.get(a.routeId);
        const stops = await ctx.db
          .query("routeStops")
          .withIndex("by_route", (q) => q.eq("routeId", a.routeId))
          .collect();
        stops.sort((s1, s2) => s1.orderIndex - s2.orderIndex);

        const progress = await ctx.db
          .query("stopProgress")
          .withIndex("by_assignment", (q) => q.eq("assignmentId", a._id))
          .collect();
        const progressByStop = new Map(
          progress.map((p) => [p.routeStopId, p]),
        );

        const stopsHydrated = await Promise.all(
          stops.map(async (s) => {
            const p = progressByStop.get(s._id);
            const proofUrl = await resolveProofUrl(ctx, p);
            return {
              _id: s._id,
              orderIndex: s.orderIndex,
              lat: s.lat,
              lng: s.lng,
              label: s.label,
              notes: s.notes ?? null,
              kind: (s.kind ?? "delivery") as "waypoint" | "delivery",
              visitedAt: p?.visitedAt ?? null,
              deliveredAt: p?.deliveredAt ?? null,
              proofPhotoUrl: proofUrl,
            };
          }),
        );

        return {
          _id: a._id,
          status: a.status,
          createdAt: a.createdAt,
          startedAt: a.startedAt ?? null,
          route: route
            ? { _id: route._id, name: route.name, color: route.color }
            : null,
          stops: stopsHydrated,
        };
      }),
    );

    hydrated.sort((a, b) => b.createdAt - a.createdAt);
    return hydrated;
  },
});

async function resolveProofUrl(
  ctx: QueryCtx,
  p:
    | {
        proofPhotoUrl?: string;
        proofPhotoStorageId?: import("./_generated/dataModel").Id<"_storage">;
      }
    | undefined,
): Promise<string | null> {
  if (!p) return null;
  if (p.proofPhotoStorageId) {
    return (await ctx.storage.getUrl(p.proofPhotoStorageId)) ?? null;
  }
  return p.proofPhotoUrl ?? null;
}

async function notifyAdmins(
  ctx: MutationCtx,
  args: { title: string; body: string; type: string },
) {
  const admins = await ctx.db
    .query("users")
    .filter((q) => q.eq(q.field("role"), "ADMIN"))
    .collect();
  const now = Date.now();
  for (const admin of admins) {
    await ctx.db.insert("notifications", {
      userId: admin._id,
      title: args.title,
      body: args.body,
      type: args.type,
      read: false,
      createdAt: now,
    });
  }
}

/** Sales user marks a stop as visited (arrived). */
export const markStopVisited = mutation({
  args: {
    assignmentId: v.id("routeAssignments"),
    routeStopId: v.id("routeStops"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new ConvexError("Not signed in");
    const assignment = await ctx.db.get(args.assignmentId);
    if (!assignment || assignment.userId !== userId) {
      throw new ConvexError("Assignment not found");
    }

    if (assignment.status === "ASSIGNED") {
      await ctx.db.patch(args.assignmentId, {
        status: "ACTIVE",
        startedAt: Date.now(),
      });
    }

    const existing = await ctx.db
      .query("stopProgress")
      .withIndex("by_assignment", (q) => q.eq("assignmentId", args.assignmentId))
      .filter((q) => q.eq(q.field("routeStopId"), args.routeStopId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, { visitedAt: Date.now() });
    } else {
      await ctx.db.insert("stopProgress", {
        assignmentId: args.assignmentId,
        routeStopId: args.routeStopId,
        visitedAt: Date.now(),
      });
    }

    const me = await ctx.db.get(userId);
    const stop = await ctx.db.get(args.routeStopId);
    const route = await ctx.db.get(assignment.routeId);
    const who = me?.name ?? me?.email ?? "Sales user";
    const code = me?.salesCode ?? "—";
    const place = stop?.label ?? "a stop";
    const routeName = route?.name ?? "route";
    await notifyAdmins(ctx, {
      type: "stop.visited",
      title: `${who} visited ${place}`,
      body: `${code} · ${routeName}`,
    });
  },
});

/** Sales user marks a stop as delivered (optionally with a proof photo). */
export const markStopDelivered = mutation({
  args: {
    assignmentId: v.id("routeAssignments"),
    routeStopId: v.id("routeStops"),
    proofPhotoStorageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new ConvexError("Not signed in");
    const assignment = await ctx.db.get(args.assignmentId);
    if (!assignment || assignment.userId !== userId) {
      throw new ConvexError("Assignment not found");
    }

    const stop = await ctx.db.get(args.routeStopId);
    if (!stop || stop.routeId !== assignment.routeId) {
      throw new ConvexError("Stop not on this route");
    }
    if ((stop.kind ?? "delivery") !== "delivery") {
      throw new ConvexError("Only delivery points can be marked delivered.");
    }

    const existing = await ctx.db
      .query("stopProgress")
      .withIndex("by_assignment", (q) => q.eq("assignmentId", args.assignmentId))
      .filter((q) => q.eq(q.field("routeStopId"), args.routeStopId))
      .first();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        visitedAt: existing.visitedAt ?? now,
        deliveredAt: now,
        ...(args.proofPhotoStorageId
          ? { proofPhotoStorageId: args.proofPhotoStorageId }
          : {}),
      });
    } else {
      await ctx.db.insert("stopProgress", {
        assignmentId: args.assignmentId,
        routeStopId: args.routeStopId,
        visitedAt: now,
        deliveredAt: now,
        ...(args.proofPhotoStorageId
          ? { proofPhotoStorageId: args.proofPhotoStorageId }
          : {}),
      });
    }

    const stops = await ctx.db
      .query("routeStops")
      .withIndex("by_route", (q) => q.eq("routeId", assignment.routeId))
      .collect();
    const progress = await ctx.db
      .query("stopProgress")
      .withIndex("by_assignment", (q) => q.eq("assignmentId", args.assignmentId))
      .collect();
    const deliveredIds = new Set(
      progress.filter((p) => p.deliveredAt !== undefined).map((p) => p.routeStopId),
    );
    if (stops.every((s) => deliveredIds.has(s._id))) {
      await ctx.db.patch(args.assignmentId, {
        status: "COMPLETED",
        completedAt: now,
      });
    }

    const me = await ctx.db.get(userId);
    const route = await ctx.db.get(assignment.routeId);
    const who = me?.name ?? me?.email ?? "Sales user";
    const code = me?.salesCode ?? "—";
    const place = stop.label ?? "a stop";
    const routeName = route?.name ?? "route";
    const withPhoto = args.proofPhotoStorageId ? " (photo attached)" : "";
    await notifyAdmins(ctx, {
      type: "stop.delivered",
      title: `${who} delivered to ${place}${withPhoto}`,
      body: `${code} · ${routeName}`,
    });
  },
});
