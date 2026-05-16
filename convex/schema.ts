import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

export default defineSchema({
  ...authTables,
  users: defineTable({
    name: v.optional(v.string()),
    image: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.number()),
    isAnonymous: v.optional(v.boolean()),
    role: v.optional(v.union(v.literal("ADMIN"), v.literal("SALES"))),
    salesCode: v.optional(v.string()),
  })
    .index("email", ["email"])
    .index("by_salesCode", ["salesCode"]),

  routes: defineTable({
    name: v.string(),
    pathJson: v.string(),
    color: v.string(),
    createdAt: v.number(),
  }),

  routeStops: defineTable({
    routeId: v.id("routes"),
    orderIndex: v.number(),
    lat: v.number(),
    lng: v.number(),
    label: v.string(),
    notes: v.optional(v.string()),
    /** waypoint = route checkpoint; delivery = customer delivery (proof required) */
    kind: v.optional(
      v.union(v.literal("waypoint"), v.literal("delivery")),
    ),
  }).index("by_route", ["routeId"]),

  routeAssignments: defineTable({
    routeId: v.id("routes"),
    userId: v.id("users"),
    status: v.union(
      v.literal("ASSIGNED"),
      v.literal("ACTIVE"),
      v.literal("COMPLETED"),
      v.literal("CANCELLED"),
    ),
    createdAt: v.number(),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_route", ["routeId"]),

  stopProgress: defineTable({
    assignmentId: v.id("routeAssignments"),
    routeStopId: v.id("routeStops"),
    visitedAt: v.optional(v.number()),
    deliveredAt: v.optional(v.number()),
    proofPhotoUrl: v.optional(v.string()),
    proofPhotoStorageId: v.optional(v.id("_storage")),
  }).index("by_assignment", ["assignmentId"]),

  liveLocations: defineTable({
    userId: v.id("users"),
    lat: v.number(),
    lng: v.number(),
    accuracy: v.optional(v.number()),
    heading: v.optional(v.number()),
    speed: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
  }).index("by_user", ["userId"]),

  inventoryItems: defineTable({
    sku: v.string(),
    name: v.string(),
    quantity: v.number(),
    unit: v.string(),
    lowStockAt: v.number(),
  }).index("by_sku", ["sku"]),

  notifications: defineTable({
    userId: v.id("users"),
    title: v.string(),
    body: v.string(),
    type: v.string(),
    read: v.boolean(),
    createdAt: v.number(),
  }).index("by_user_read", ["userId", "read"]),
});
