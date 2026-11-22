import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "./_lib/auth.js";
import {
  clientError,
  handleOptions,
  json,
  requireStringId,
} from "./_lib/http.js";
import { getDb } from "./_lib/mongo.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  try {
    const { auth } = await requireAuth(req);
    const userId = auth.id;
    await assertRateLimit(req, "saves", userId);

    const db = await getDb();
    const savesCol = db.collection("saves");
    const recipesCol = db.collection("recipes");

    if (req.method === "GET") {
      const docs = await savesCol.find({ userId }).toArray();
      return json(req, res, 200, {
        savedIds: docs.map((d) => d.recipeId as string),
      });
    }

    if (req.method === "POST") {
      const recipeId = requireStringId(
        (req.body as { recipeId?: unknown })?.recipeId,
        "recipeId",
      );

      const existing = await savesCol.findOne({ userId, recipeId });
      if (existing) {
        await savesCol.deleteOne({ userId, recipeId });
        await recipesCol.updateOne(
          { id: recipeId },
          {
            $inc: { saveCount: -1 },
            $set: { updatedAt: new Date().toISOString() },
          },
        );
      } else {
        await savesCol.insertOne({
          userId,
          recipeId,
          createdAt: new Date().toISOString(),
        });
        await recipesCol.updateOne(
          { id: recipeId },
          {
            $inc: { saveCount: 1 },
            $set: { updatedAt: new Date().toISOString() },
          },
        );
      }

      const docs = await savesCol.find({ userId }).toArray();
      const recipe = await recipesCol.findOne({ id: recipeId });
      return json(req, res, 200, {
        savedIds: docs.map((d) => d.recipeId as string),
        saveCount: Math.max(0, (recipe?.saveCount as number) ?? 0),
      });
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Saves error") },
      retryAfterHeader(err),
    );
  }
}
