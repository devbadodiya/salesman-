import { query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) {
      return null;
    }
    const user = await ctx.db.get(userId);
    if (!user) {
      return null;
    }
    return {
      _id: user._id,
      email: user.email ?? null,
      name: user.name ?? null,
      role: (user.role ?? "SALES") as "ADMIN" | "SALES",
      salesCode: user.salesCode ?? null,
    };
  },
});
