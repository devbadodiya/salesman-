import { v } from "convex/values";
import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";

/** Upsert the signed-in user's current GPS position. */
export const upsertMine = mutation({
  args: {
    lat: v.number(),
    lng: v.number(),
    accuracy: v.optional(v.number()),
    heading: v.optional(v.number()),
    speed: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      throw new ConvexError("Not signed in");
    }
    const now = Date.now();
    const existing = await ctx.db
      .query("liveLocations")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const payload = {
      lat: args.lat,
      lng: args.lng,
      accuracy: args.accuracy,
      heading: args.heading,
      speed: args.speed,
      updatedAt: now,
    };
    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert("liveLocations", { userId, ...payload });
    }
  },
});

/** Read the signed-in user's last reported position. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const row = await ctx.db
      .query("liveLocations")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!row) return null;
    return {
      lat: row.lat,
      lng: row.lng,
      accuracy: row.accuracy ?? null,
      heading: row.heading ?? null,
      speed: row.speed ?? null,
      updatedAt: row.updatedAt ?? row._creationTime,
    };
  },
});
