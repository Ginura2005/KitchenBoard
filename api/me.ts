import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "./_lib/auth.js";
import {
  emailConfigured,
  sendLoginEmail,
  sendWelcomeEmail,
} from "./_lib/email.js";
import { clientError, handleOptions, json } from "./_lib/http.js";
import { getDb } from "./_lib/mongo.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

const LOGIN_EMAIL_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (req.method !== "GET" && req.method !== "POST") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  try {
    await assertRateLimit(req, "me");
    const { auth, isNew } = await requireAuth(req);
    const db = await getDb();
    const users = db.collection("users");
    const nowIso = new Date().toISOString();

    let welcomeSent = false;
    let loginNoticeSent = false;

    if (isNew && auth.email && emailConfigured()) {
      const result = await sendWelcomeEmail({
        to: auth.email,
        name: auth.name,
      });
      welcomeSent = Boolean(result.ok);
      if (result.ok) {
        await users.updateOne(
          { id: auth.id },
          { $set: { welcomeEmailSentAt: nowIso } },
        );
        await db.collection("notifications").insertOne({
          id: `n_welcome_${auth.id}_${Date.now()}`,
          userId: auth.id,
          type: "badge",
          message: "Welcome to KitchenBoard — check your inbox for a hello.",
          time: "Just now",
          read: false,
          createdAt: nowIso,
        });
      }
    }

    if (req.method === "POST") {
      const body = (req.body ?? {}) as {
        event?: string;
        newsletterOptIn?: boolean;
      };

      if (typeof body.newsletterOptIn === "boolean") {
        await users.updateOne(
          { id: auth.id },
          {
            $set: {
              newsletterOptIn: body.newsletterOptIn,
              updatedAt: nowIso,
            },
          },
        );
        return json(req, res, 200, {
          user: { ...auth, newsletterOptIn: body.newsletterOptIn },
          emailConfigured: emailConfigured(),
        });
      }

      if (body.event === "login" && auth.email && emailConfigured()) {
        const doc = await users.findOne({ id: auth.id });
        const last = doc?.lastLoginEmailAt
          ? Date.parse(String(doc.lastLoginEmailAt))
          : 0;
        if (!Number.isFinite(last) || Date.now() - last > LOGIN_EMAIL_COOLDOWN_MS) {
          const result = await sendLoginEmail({
            to: auth.email,
            name: auth.name,
            whenIso: nowIso,
          });
          loginNoticeSent = Boolean(result.ok);
          if (result.ok) {
            await users.updateOne(
              { id: auth.id },
              {
                $set: {
                  lastLoginEmailAt: nowIso,
                  lastSeenAt: nowIso,
                },
              },
            );
          }
        } else {
          await users.updateOne(
            { id: auth.id },
            { $set: { lastSeenAt: nowIso } },
          );
        }
      }
    }

    const fresh = await users.findOne({ id: auth.id });
    return json(req, res, 200, {
      user: {
        ...auth,
        newsletterOptIn: fresh?.newsletterOptIn !== false,
      },
      emailConfigured: emailConfigured(),
      welcomeSent,
      loginNoticeSent,
      isNew,
    });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Auth failed") },
      retryAfterHeader(err),
    );
  }
}
