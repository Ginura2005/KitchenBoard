import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  mockNotifications,
  mockRecipes,
  mockUsers,
} from "../src/data/mockData.js";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "./_lib/auth.js";
import { ensureIndexes, getDb } from "./_lib/mongo.js";
import { clientError, handleOptions, json } from "./_lib/http.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (req.method !== "POST") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  try {
    const { auth } = await requireAuth(req);
    if (auth.role !== "admin") {
      return json(req, res, 403, { error: "Admin only" });
    }
    await assertRateLimit(req, "seed", auth.id);

    const force = Boolean(
      (req.body as { force?: boolean } | undefined)?.force,
    );

    const db = await getDb();
    await ensureIndexes(db);

    const recipesCol = db.collection("recipes");
    const usersCol = db.collection("users");
    const notificationsCol = db.collection("notifications");

    const existingCount = await recipesCol.countDocuments();
    if (existingCount > 0 && !force) {
      return json(req, res, 200, {
        seeded: false,
        message: "Database already has recipes. Pass { force: true } to reseed.",
        recipes: existingCount,
      });
    }

    if (force) {
      await Promise.all([
        recipesCol.deleteMany({}),
        usersCol.deleteMany({ id: { $regex: /^u-/ } }),
        notificationsCol.deleteMany({}),
        db.collection("votes").deleteMany({}),
        db.collection("saves").deleteMany({}),
      ]);
    }

    if (mockRecipes.length) {
      await recipesCol.insertMany(mockRecipes.map((r) => ({ ...r })));
    }
    if (mockUsers.length) {
      await usersCol.insertMany(mockUsers.map((u) => ({ ...u })));
    }
    if (mockNotifications.length) {
      await notificationsCol.insertMany(
        mockNotifications.map((n) => ({ ...n, userId: "u-you" })),
      );
    }

    const defaultSaves = [
      "r-salmon",
      "r-kottu",
      "r-pancakes",
      "r-kiribath",
      "r-sourdough",
    ];
    await db.collection("saves").insertMany(
      defaultSaves.map((recipeId) => ({
        userId: "u-you",
        recipeId,
        createdAt: new Date().toISOString(),
      })),
    );

    return json(req, res, 201, {
      seeded: true,
      recipes: mockRecipes.length,
      users: mockUsers.length,
      notifications: mockNotifications.length,
      saves: defaultSaves.length,
    });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Seed failed") },
      retryAfterHeader(err),
    );
  }
}
