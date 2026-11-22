import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { Recipe, RecipeDraft } from "../../src/types/recipe.js";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
  spendCredits,
} from "../_lib/auth.js";
import { isAllowedImageUrl } from "../_lib/imagePipeline.js";
import {
  clientError,
  handleOptions,
  json,
  requireStringId,
} from "../_lib/http.js";
import { getDb } from "../_lib/mongo.js";
import { assertRateLimit } from "../_lib/ratelimit.js";

const STATUSES = new Set(["approved", "pending", "rejected"]);

function toRecipe(doc: Record<string, unknown>): Recipe {
  const { _id, ...rest } = doc;
  return rest as unknown as Recipe;
}

function validateDraft(draft: RecipeDraft): void {
  if (!draft?.title?.trim() || draft.title.trim().length > 120) {
    throw Object.assign(new Error("title is required"), { statusCode: 400 });
  }
  if (!Array.isArray(draft.ingredients) || draft.ingredients.length === 0) {
    throw Object.assign(new Error("ingredients required"), { statusCode: 400 });
  }
  if (draft.ingredients.length > 80) {
    throw Object.assign(new Error("Too many ingredients"), { statusCode: 400 });
  }
  if (!Array.isArray(draft.instructions) || draft.instructions.length === 0) {
    throw Object.assign(new Error("instructions required"), {
      statusCode: 400,
    });
  }
  if (draft.instructions.length > 60) {
    throw Object.assign(new Error("Too many steps"), { statusCode: 400 });
  }
  if (draft.image && !isAllowedImageUrl(draft.image)) {
    throw Object.assign(new Error("Image URL not allowed"), {
      statusCode: 400,
    });
  }
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  try {
    const db = await getDb();
    const recipes = db.collection("recipes");

    if (req.method === "GET") {
      await assertRateLimit(req, "recipes_read");

      let status =
        typeof req.query.status === "string" ? req.query.status : "approved";
      if (!STATUSES.has(status)) status = "approved";

      // Pending/rejected lists require auth (author sees own via client filter later)
      let authId: string | null = null;
      let isAdmin = false;
      if (status !== "approved") {
        const { auth } = await requireAuth(req);
        authId = auth.id;
        isAdmin = auth.role === "admin";
      }

      const limitRaw = Number(req.query.limit ?? 24);
      const limit = Math.min(48, Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 24));
      const skipRaw = Number(req.query.skip ?? 0);
      const skip = Math.max(0, Number.isFinite(skipRaw) ? skipRaw : 0);

      const filter: Record<string, unknown> = { status };
      if (status === "pending" && authId && !isAdmin) {
        filter.authorId = authId;
      }

      const docs = await recipes
        .find(filter, {
          projection: {
            instructions: 0,
          },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray();

      const total = await recipes.countDocuments(filter);
      return json(
        req,
        res,
        200,
        { recipes: docs.map((d) => toRecipe(d)), total, limit, skip },
        status === "approved"
          ? {
              "Cache-Control":
                "public, s-maxage=30, stale-while-revalidate=120",
            }
          : { "Cache-Control": "private, no-store" },
      );
    }

    if (req.method === "POST") {
      const { auth } = await requireAuth(req);
      await assertRateLimit(req, "recipes_write", auth.id);

      const draft = req.body as RecipeDraft;
      validateDraft(draft);
      await spendCredits(auth.id, 2, auth.role);

      const nowIso = new Date().toISOString();
      const recipe: Recipe = {
        id: `r-${Date.now()}`,
        title: draft.title.trim(),
        description: (draft.description ?? "").trim().slice(0, 2000),
        authorId: auth.id,
        createdAt: nowIso,
        updatedAt: nowIso,
        cookingTime: Number(draft.cookingTime) || 30,
        difficulty: draft.difficulty ?? "Easy",
        servings: Number(draft.servings) || 2,
        ingredients: draft.ingredients.map(String).slice(0, 80),
        instructions: draft.instructions.slice(0, 60),
        category: draft.category || "Dinner",
        cuisine: (draft.cuisine || "Home-style").slice(0, 80),
        tags: (draft.tags ?? []).map(String).slice(0, 20),
        image: draft.image,
        votes: 0,
        forkCount: 0,
        saveCount: 0,
        status: "pending",
        version: 1,
        parentRecipeId: draft.parentRecipeId
          ? requireStringId(draft.parentRecipeId, "parentRecipeId")
          : undefined,
        changeNote: draft.changeNote?.slice(0, 500),
      };

      await recipes.insertOne({ ...recipe });

      if (recipe.parentRecipeId) {
        await recipes.updateOne(
          { id: recipe.parentRecipeId },
          { $inc: { forkCount: 1 }, $set: { updatedAt: nowIso } },
        );
      }

      await db.collection("notifications").insertOne({
        id: `n-${Date.now()}`,
        type: "pending",
        message: `Your ${recipe.parentRecipeId ? "version" : "recipe"} "${recipe.title}" was sent and is waiting for approval.`,
        time: "just now",
        read: false,
        recipeId: recipe.id,
        userId: auth.id,
      });

      return json(req, res, 201, { recipe });
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Recipes error") },
      retryAfterHeader(err),
    );
  }
}
