import { v, ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { mutation, query } from "./_generated/server";

/** Most recent notifications for the signed-in user (up to 30). */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return { items: [], unread: 0 };
    const all = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", userId))
      .collect();
    all.sort((a, b) => b.createdAt - a.createdAt);
    const items = all.slice(0, 30).map((n) => ({
      _id: n._id,
      title: n.title,
      body: n.body,
      type: n.type,
      read: n.read,
      createdAt: n.createdAt,
    }));
    const unread = all.filter((n) => !n.read).length;
    return { items, unread };
  },
});

export const markRead = mutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, { id }) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new ConvexError("Not signed in");
    const n = await ctx.db.get(id);
    if (!n || n.userId !== userId) return;
    if (!n.read) await ctx.db.patch(id, { read: true });
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) throw new ConvexError("Not signed in");
    const unread = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) => q.eq("userId", userId).eq("read", false))
      .collect();
    for (const n of unread) await ctx.db.patch(n._id, { read: true });
  },
});
