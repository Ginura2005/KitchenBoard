import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
  spendCredits,
} from "./_lib/auth.js";
import { processAndStoreImage } from "./_lib/imagePipeline.js";
import { clientError, handleOptions, json } from "./_lib/http.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req: VercelRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (req.method !== "POST") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return json(req, res, 503, { error: "Blob storage is not configured" });
  }

  try {
    const { auth } = await requireAuth(req);
    await assertRateLimit(req, "upload", auth.id);

    await spendCredits(auth.id, 1, auth.role);

    const buffer = await readRawBody(req);
    const result = await processAndStoreImage(buffer, auth.id);
    return json(req, res, 200, result);
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Upload failed") },
      retryAfterHeader(err),
    );
  }
}
