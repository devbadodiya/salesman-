import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new ConvexError("Not signed in");
  const me = await ctx.db.get(userId);
  if (!me || me.role !== "ADMIN") throw new ConvexError("Admins only");
  return { userId, me };
}

/** All sales users with their last reported location and active assignment. */
export const salesPositions = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const users = await ctx.db.query("users").collect();
    const sales = users.filter((u) => u.role === "SALES");

    const results = await Promise.all(
      sales.map(async (u) => {
        const loc = await ctx.db
          .query("liveLocations")
          .withIndex("by_user", (q) => q.eq("userId", u._id))
          .first();

        const assignments = await ctx.db
          .query("routeAssignments")
          .withIndex("by_user", (q) => q.eq("userId", u._id))
          .collect();
        const active = assignments.find(
          (a) => a.status === "ASSIGNED" || a.status === "ACTIVE",
        );
        const route = active ? await ctx.db.get(active.routeId) : null;
        const stops = active
          ? await ctx.db
              .query("routeStops")
              .withIndex("by_route", (q) => q.eq("routeId", active.routeId))
              .collect()
          : [];
        const progress = active
          ? await ctx.db
              .query("stopProgress")
              .withIndex("by_assignment", (q) =>
                q.eq("assignmentId", active._id),
              )
              .collect()
          : [];
        const deliveredCount = progress.filter(
          (p) => p.deliveredAt !== undefined,
        ).length;
        const visitedSet = new Set(
          progress.filter((p) => p.visitedAt !== undefined).map((p) => p.routeStopId),
        );
        const deliveredSet = new Set(
          progress.filter((p) => p.deliveredAt !== undefined).map((p) => p.routeStopId),
        );
        stops.sort((s1, s2) => s1.orderIndex - s2.orderIndex);

        return {
          _id: u._id,
          name: u.name ?? null,
          email: u.email ?? null,
          salesCode: u.salesCode ?? null,
          lastLocation: loc
            ? {
                lat: loc.lat,
                lng: loc.lng,
                accuracy: loc.accuracy ?? null,
                heading: loc.heading ?? null,
                speed: loc.speed ?? null,
                updatedAt: loc.updatedAt ?? loc._creationTime,
              }
            : null,
          activeAssignment: active
            ? {
                _id: active._id,
                status: active.status,
                routeName: route?.name ?? null,
                routeColor: route?.color ?? "#2563eb",
                totalStops: stops.length,
                deliveredStops: deliveredCount,
                stops: stops.map((s) => ({
                  _id: s._id,
                  lat: s.lat,
                  lng: s.lng,
                  label: s.label,
                  orderIndex: s.orderIndex,
                  visited: visitedSet.has(s._id),
                  delivered: deliveredSet.has(s._id),
                })),
              }
            : null,
        };
      }),
    );

    results.sort((a, b) => {
      const aHas = a.lastLocation ? 0 : 1;
      const bHas = b.lastLocation ? 0 : 1;
      if (aHas !== bHas) return aHas - bHas;
      return (a.salesCode ?? "").localeCompare(b.salesCode ?? "");
    });

    return results;
  },
});

/** Search sales users by salesCode (prefix), name, or email. */
export const searchSales = query({
  args: { q: v.string() },
  handler: async (ctx, { q }) => {
    await requireAdmin(ctx);
    const needle = q.trim().toLowerCase();
    if (needle.length === 0) {
      const all = await ctx.db.query("users").collect();
      return all
        .filter((u) => u.role === "SALES")
        .slice(0, 10)
        .map((u) => ({
          _id: u._id,
          name: u.name ?? null,
          email: u.email ?? null,
          salesCode: u.salesCode ?? null,
        }));
    }
    const users = await ctx.db.query("users").collect();
    const matches = users
      .filter((u) => u.role === "SALES")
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
      .slice(0, 10)
      .map((u) => ({
        _id: u._id,
        name: u.name ?? null,
        email: u.email ?? null,
        salesCode: u.salesCode ?? null,
      }));
    return matches;
  },
});

/** All sales users for the assign-route picker (client-side search). Includes last GPS when available. */
export const listSalesUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    const sales = users.filter((u) => u.role === "SALES");
    const rows = await Promise.all(
      sales.map(async (u) => {
        const loc = await ctx.db
          .query("liveLocations")
          .withIndex("by_user", (q) => q.eq("userId", u._id))
          .first();
        return {
          _id: u._id,
          name: u.name ?? null,
          email: u.email ?? null,
          salesCode: u.salesCode ?? null,
          lastLocation:
            loc
              ? { lat: loc.lat, lng: loc.lng }
              : null,
        };
      }),
    );
    rows.sort((a, b) =>
      (a.salesCode ?? "").localeCompare(b.salesCode ?? ""),
    );
    return rows;
  },
});

/** Admin creates a route, its stops, and assigns it to one sales user. */
export const createRouteAndAssign = mutation({
  args: {
    name: v.string(),
    color: v.optional(v.string()),
    userId: v.id("users"),
    stops: v.array(
      v.object({
        lat: v.number(),
        lng: v.number(),
        label: v.string(),
        notes: v.optional(v.string()),
        kind: v.optional(
          v.union(v.literal("waypoint"), v.literal("delivery")),
        ),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (args.stops.length === 0) {
      throw new ConvexError("Add at least one point on the route.");
    }
    const deliveryCount = args.stops.filter(
      (s) => (s.kind ?? "delivery") === "delivery",
    ).length;
    if (deliveryCount === 0) {
      throw new ConvexError("Add at least one delivery point.");
    }
    const assignee = await ctx.db.get(args.userId);
    if (!assignee || assignee.role !== "SALES") {
      throw new ConvexError("Sales user not found.");
    }

    const existingAssignments = await ctx.db
      .query("routeAssignments")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    for (const a of existingAssignments) {
      if (a.status === "ASSIGNED" || a.status === "ACTIVE") {
        await ctx.db.patch(a._id, { status: "CANCELLED" });
      }
    }

    const routeId: Id<"routes"> = await ctx.db.insert("routes", {
      name: args.name.trim() || "Route",
      color: args.color ?? "#2563eb",
      pathJson: JSON.stringify(args.stops.map(({ lat, lng }) => ({ lat, lng }))),
      createdAt: Date.now(),
    });

    for (let i = 0; i < args.stops.length; i++) {
      const s = args.stops[i];
      const kind = s.kind ?? "delivery";
      await ctx.db.insert("routeStops", {
        routeId,
        orderIndex: i,
        lat: s.lat,
        lng: s.lng,
        label: s.label.trim() || (kind === "waypoint" ? `Route point ${i + 1}` : `Delivery ${i + 1}`),
        notes: s.notes,
        kind,
      });
    }

    const assignmentId = await ctx.db.insert("routeAssignments", {
      routeId,
      userId: args.userId,
      status: "ASSIGNED",
      createdAt: Date.now(),
    });

    await ctx.db.insert("notifications", {
      userId: args.userId,
      title: "New route assigned",
      body: `${args.stops.length} stop${
        args.stops.length === 1 ? "" : "s"
      } on “${args.name.trim() || "Route"}”.`,
      type: "ASSIGNMENT",
      read: false,
      createdAt: Date.now(),
    });

    return { routeId, assignmentId };
  },
});
