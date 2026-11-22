import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getDb } from "./_lib/mongo.js";
import { handleOptions, json } from "./_lib/http.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (req.method !== "GET") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  try {
    if (!process.env.MONGODB_URI) {
      return json(req, res, 503, { ok: false });
    }
    const db = await getDb();
    const ping = await db.command({ ping: 1 });
    return json(req, res, 200, { ok: ping.ok === 1 });
  } catch {
    return json(req, res, 500, { ok: false });
  }
}
