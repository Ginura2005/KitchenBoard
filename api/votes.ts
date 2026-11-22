import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { VoteDirection } from "../src/types/recipe.js";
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
    await assertRateLimit(req, "votes", userId);

    const db = await getDb();
    const votesCol = db.collection("votes");
    const recipesCol = db.collection("recipes");

    if (req.method === "GET") {
      const docs = await votesCol.find({ userId }).toArray();
      const votes: Record<string, VoteDirection> = {};
      for (const doc of docs) {
        if (doc.direction === 1 || doc.direction === -1) {
          votes[doc.recipeId as string] = doc.direction;
        }
      }
      return json(req, res, 200, { votes });
    }

    if (req.method === "POST") {
      const body = req.body as {
        recipeId?: unknown;
        direction?: VoteDirection;
      };
      const recipeId = requireStringId(body.recipeId, "recipeId");
      const direction = body.direction;
      if (direction !== 1 && direction !== -1) {
        return json(req, res, 400, { error: "recipeId and direction required" });
      }

      const existing = await votesCol.findOne({ userId, recipeId });
      let delta = 0;

      if (existing?.direction === direction) {
        delta = -direction;
        await votesCol.deleteOne({ userId, recipeId });
      } else if (existing?.direction) {
        delta = direction - (existing.direction as number);
        await votesCol.updateOne(
          { userId, recipeId },
          { $set: { direction, updatedAt: new Date().toISOString() } },
        );
      } else {
        delta = direction;
        await votesCol.insertOne({
          userId,
          recipeId,
          direction,
          createdAt: new Date().toISOString(),
        });
      }

      if (delta !== 0) {
        await recipesCol.updateOne(
          { id: recipeId },
          {
            $inc: { votes: delta },
            $set: { updatedAt: new Date().toISOString() },
          },
        );
      }

      const docs = await votesCol.find({ userId }).toArray();
      const votes: Record<string, VoteDirection> = {};
      for (const doc of docs) {
        if (doc.direction === 1 || doc.direction === -1) {
          votes[doc.recipeId as string] = doc.direction;
        }
      }
      const recipe = await recipesCol.findOne({ id: recipeId });
      return json(req, res, 200, {
        votes,
        recipeVotes: recipe?.votes ?? 0,
      });
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Votes error") },
      retryAfterHeader(err),
    );
  }
}
