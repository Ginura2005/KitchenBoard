import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Recipe } from "../../src/types/recipe.js";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "../_lib/auth.js";
import { clientError, handleOptions, json } from "../_lib/http.js";
import { getDb } from "../_lib/mongo.js";
import { assertRateLimit } from "../_lib/ratelimit.js";

function toRecipe(doc: Record<string, unknown>): Recipe {
  const { _id, ...rest } = doc;
  return rest as unknown as Recipe;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  const id = typeof req.query.id === "string" ? req.query.id : undefined;
  if (!id || id.length > 128) {
    return json(req, res, 400, { error: "Missing recipe id" });
  }

  try {
    const db = await getDb();
    const recipes = db.collection("recipes");

    if (req.method === "GET") {
      await assertRateLimit(req, "recipes_read");
      const doc = await recipes.findOne({ id });
      if (!doc) return json(req, res, 404, { error: "Not found" });
      return json(req, res, 200, { recipe: toRecipe(doc) });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const { auth } = await requireAuth(req);
      await assertRateLimit(req, "recipes_write", auth.id);
      const existing = await recipes.findOne({ id });
      if (!existing) return json(req, res, 404, { error: "Not found" });

      const body = (req.body ?? {}) as Record<string, unknown>;
      const action =
        req.method === "DELETE"
          ? "delete"
          : typeof body.action === "string"
            ? body.action
            : undefined;
      const nowIso = new Date().toISOString();

      if (action === "approve" || action === "reject") {
        if (auth.role !== "admin") {
          return json(req, res, 403, { error: "Admin only" });
        }

        const status = action === "approve" ? "approved" : "rejected";
        const update: Record<string, unknown> = {
          status,
          updatedAt: nowIso,
        };
        if (action === "approve") update.badge = "recently-approved";

        const updated = await recipes.findOneAndUpdate(
          { id },
          { $set: update },
          { returnDocument: "after" },
        );

        await db.collection("notifications").insertOne({
          id: `n-${Date.now()}`,
          type: action === "approve" ? "approved" : "comment",
          message:
            action === "approve"
              ? `"${existing.title}" was approved and is now live on the fridge!`
              : `"${existing.title}" was rejected with feedback requested.`,
          time: "just now",
          read: false,
          recipeId: id,
          userId: existing.authorId,
        });

        return json(req, res, 200, {
          recipe: updated ? toRecipe(updated as unknown as Record<string, unknown>) : null,
        });
      }

      if (action === "delete") {
        if (existing.authorId !== auth.id && auth.role !== "admin") {
          return json(req, res, 403, { error: "Not allowed" });
        }

        await recipes.deleteMany({
          $or: [{ id }, { parentRecipeId: id }],
        });
        await db.collection("saves").deleteMany({ recipeId: id });
        await db.collection("votes").deleteMany({ recipeId: id });
        return json(req, res, 200, { ok: true });
      }

      return json(req, res, 400, { error: "Unknown action" });
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Recipe error") },
      retryAfterHeader(err),
    );
  }
}
