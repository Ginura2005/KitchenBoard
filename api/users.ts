import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { User } from "../src/types/recipe.js";
import { getDb } from "./_lib/mongo.js";
import { clientError, handleOptions, json } from "./_lib/http.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (req.method !== "GET") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  try {
    const db = await getDb();
    const docs = await db.collection("users").find({}).limit(500).toArray();
    const users: User[] = docs.map((d) => {
      const {
        _id,
        email: _email,
        credits: _c,
        creditsResetAt: _r,
        createdAt: _ca,
        updatedAt: _ua,
        ...rest
      } = d;
      return rest as unknown as User;
    });
    return json(req, res, 200, { users }, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    });
  } catch (err) {
    return json(req, res, 500, { error: clientError(err, "Users error") });
  }
}
