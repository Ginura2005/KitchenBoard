import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { AppNotification } from "../src/types/recipe.js";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "./_lib/auth.js";
import { clientError, handleOptions, json } from "./_lib/http.js";
import { getDb } from "./_lib/mongo.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  try {
    const { auth } = await requireAuth(req);
    await assertRateLimit(req, "me", auth.id);
    const userId = auth.id;
    const db = await getDb();
    const col = db.collection("notifications");

    if (req.method === "GET") {
      const docs = await col
        .find({ userId })
        .sort({ _id: -1 })
        .limit(50)
        .toArray();
      const notifications: AppNotification[] = docs.map((d) => {
        const { _id, userId: _uid, ...rest } = d;
        return rest as unknown as AppNotification;
      });
      return json(req, res, 200, { notifications });
    }

    if (req.method === "PATCH") {
      await col.updateMany({ userId }, { $set: { read: true } });
      return json(req, res, 200, { ok: true });
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Notifications error") },
      retryAfterHeader(err),
    );
  }
}
