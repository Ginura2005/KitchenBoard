import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  authErrorStatus,
  requireAuth,
  retryAfterHeader,
} from "./_lib/auth.js";
import { emailConfigured } from "./_lib/email.js";
import { clientError, handleOptions, json } from "./_lib/http.js";
import { getDb } from "./_lib/mongo.js";
import {
  buildMonthlyDigestBody,
  listSubscribers,
  newNewsletterId,
  sendNewsletterNow,
  type NewsletterDoc,
  type NewsletterStatus,
} from "./_lib/newsletter.js";
import { assertRateLimit } from "./_lib/ratelimit.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STATUSES = new Set<NewsletterStatus>([
  "draft",
  "scheduled",
  "sending",
  "sent",
]);

function toPublic(doc: Record<string, unknown>): NewsletterDoc {
  const { _id, ...rest } = doc;
  return rest as unknown as NewsletterDoc;
}

function isCronRequest(req: VercelRequest): boolean {
  if (req.query.cron === "1" || req.query.cron === "true") return true;
  if (req.headers["x-vercel-cron"] === "1") return true;
  return false;
}

async function handleCron(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET" && req.method !== "POST") {
    return json(req, res, 405, { error: "Method not allowed" });
  }

  // Vercel Cron sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set.
  // Headers like x-vercel-cron can be faked by anyone, so the secret is the only check.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization;
  if (!cronSecret) {
    if (process.env.VERCEL) {
      return json(req, res, 503, { error: "CRON_SECRET not configured" });
    }
  } else if (authHeader !== `Bearer ${cronSecret}`) {
    return json(req, res, 401, { error: "Unauthorized" });
  }

  try {
    if (!emailConfigured()) {
      return json(req, res, 503, { error: "Email not configured", ok: false });
    }

    const db = await getDb();
    const col = db.collection("newsletters");
    const nowIso = new Date().toISOString();

    const existing = await col.findOne({
      status: "scheduled",
      $or: [
        { scheduledFor: null },
        { scheduledFor: { $exists: false } },
        { scheduledFor: { $lte: nowIso } },
      ],
    });

    let newsletter: NewsletterDoc;
    if (existing) {
      newsletter = toPublic(existing as Record<string, unknown>);
    } else {
      const digest = await buildMonthlyDigestBody(db);
      newsletter = {
        id: newNewsletterId(),
        title: digest.title,
        subject: digest.subject,
        body: digest.body,
        status: "scheduled",
        scheduledFor: nowIso,
        sentAt: null,
        recipientCount: 0,
        createdBy: "cron",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await col.insertOne(newsletter);
    }

    const result = await sendNewsletterNow(db, newsletter);
    return json(req, res, 200, {
      ok: true,
      result,
      newsletterId: newsletter.id,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cron failed";
    console.error("[newsletter cron]", message);
    return json(req, res, 500, { ok: false, error: "Cron failed" });
  }
}

async function handleAdmin(req: VercelRequest, res: VercelResponse) {
  const { auth } = await requireAuth(req);
  if (auth.role !== "admin") {
    return json(req, res, 403, { error: "Admin only" });
  }
  await assertRateLimit(req, "newsletter", auth.id);

  const db = await getDb();
  const col = db.collection("newsletters");

  if (req.method === "GET") {
    const docs = await col.find({}).sort({ updatedAt: -1 }).limit(50).toArray();
    const subscribers = await listSubscribers(db);
    return json(req, res, 200, {
      newsletters: docs.map((d) => toPublic(d as Record<string, unknown>)),
      subscriberCount: subscribers.length,
      emailConfigured: emailConfigured(),
    });
  }

  if (req.method === "POST") {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "create";

    if (action === "send") {
      const id = typeof body.id === "string" ? body.id : "";
      if (!id) return json(req, res, 400, { error: "Missing newsletter id" });
      const doc = await col.findOne({ id });
      if (!doc) return json(req, res, 404, { error: "Not found" });
      if (!emailConfigured()) {
        return json(req, res, 503, {
          error: "Email is not configured (RESEND_API_KEY)",
        });
      }
      const result = await sendNewsletterNow(
        db,
        toPublic(doc as Record<string, unknown>),
      );
      const updated = await col.findOne({ id });
      return json(req, res, 200, {
        newsletter: updated
          ? toPublic(updated as Record<string, unknown>)
          : null,
        result,
      });
    }

    const title =
      typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    const subject =
      typeof body.subject === "string"
        ? body.subject.trim().slice(0, 180)
        : "";
    const newsletterBody =
      typeof body.body === "string" ? body.body.trim().slice(0, 20_000) : "";
    if (!title || !subject || !newsletterBody) {
      return json(req, res, 400, {
        error: "title, subject, and body are required",
      });
    }
    const status: NewsletterStatus =
      body.status === "scheduled" ? "scheduled" : "draft";
    const scheduledFor =
      typeof body.scheduledFor === "string" && body.scheduledFor
        ? body.scheduledFor
        : null;
    const now = new Date().toISOString();
    const doc: NewsletterDoc = {
      id: newNewsletterId(),
      title,
      subject,
      body: newsletterBody,
      status,
      scheduledFor,
      sentAt: null,
      recipientCount: 0,
      createdBy: auth.id,
      createdAt: now,
      updatedAt: now,
    };
    await col.insertOne(doc);
    return json(req, res, 201, { newsletter: doc });
  }

  if (req.method === "PATCH") {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id : "";
    if (!id) return json(req, res, 400, { error: "Missing id" });
    const existing = await col.findOne({ id });
    if (!existing) return json(req, res, 404, { error: "Not found" });
    if (existing.status === "sent" || existing.status === "sending") {
      return json(req, res, 400, { error: "Cannot edit a sent newsletter" });
    }

    const $set: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof body.title === "string")
      $set.title = body.title.trim().slice(0, 120);
    if (typeof body.subject === "string")
      $set.subject = body.subject.trim().slice(0, 180);
    if (typeof body.body === "string")
      $set.body = body.body.trim().slice(0, 20_000);
    if (
      typeof body.status === "string" &&
      STATUSES.has(body.status as NewsletterStatus)
    ) {
      if (body.status === "sent" || body.status === "sending") {
        return json(req, res, 400, { error: "Use send action instead" });
      }
      $set.status = body.status;
    }
    if ("scheduledFor" in body) {
      $set.scheduledFor =
        typeof body.scheduledFor === "string" && body.scheduledFor
          ? body.scheduledFor
          : null;
    }

    await col.updateOne({ id }, { $set });
    const updated = await col.findOne({ id });
    return json(req, res, 200, {
      newsletter: updated
        ? toPublic(updated as Record<string, unknown>)
        : null,
    });
  }

  if (req.method === "DELETE") {
    const id =
      typeof req.query.id === "string"
        ? req.query.id
        : typeof (req.body as { id?: string } | undefined)?.id === "string"
          ? (req.body as { id: string }).id
          : "";
    if (!id) return json(req, res, 400, { error: "Missing id" });
    await col.deleteOne({ id });
    return json(req, res, 200, { ok: true });
  }

  return json(req, res, 405, { error: "Method not allowed" });
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  if (handleOptions(req, res)) return;

  if (isCronRequest(req)) {
    return handleCron(req, res);
  }

  if (req.query.admin === "1" || req.query.admin === "true") {
    try {
      return await handleAdmin(req, res);
    } catch (err) {
      return json(
        req,
        res,
        authErrorStatus(err),
        { error: clientError(err, "Newsletter admin failed") },
        retryAfterHeader(err),
      );
    }
  }

  try {
    await assertRateLimit(req, "newsletter");
    const db = await getDb();

    if (req.method === "POST") {
      const body = (req.body ?? {}) as {
        email?: string;
        name?: string;
        action?: "subscribe" | "unsubscribe";
      };
      const action =
        body.action === "unsubscribe" ? "unsubscribe" : "subscribe";
      const email = String(body.email ?? "")
        .trim()
        .toLowerCase();
      if (!EMAIL_RE.test(email) || email.length > 200) {
        return json(req, res, 400, { error: "Valid email required" });
      }
      const now = new Date().toISOString();
      const col = db.collection("newsletter_subscribers");

      if (action === "unsubscribe") {
        await col.updateOne(
          { email },
          {
            $set: { status: "unsubscribed", updatedAt: now },
            $setOnInsert: { email, createdAt: now },
          },
          { upsert: true },
        );
        await db.collection("users").updateMany(
          { email },
          { $set: { newsletterOptIn: false, updatedAt: now } },
        );
        return json(req, res, 200, { ok: true, status: "unsubscribed" });
      }

      await col.updateOne(
        { email },
        {
          $set: {
            email,
            status: "subscribed",
            name:
              typeof body.name === "string"
                ? body.name.trim().slice(0, 80)
                : undefined,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true },
      );
      await db.collection("users").updateMany(
        { email },
        { $set: { newsletterOptIn: true, updatedAt: now } },
      );
      return json(req, res, 200, { ok: true, status: "subscribed" });
    }

    if (req.method === "GET") {
      try {
        const { auth } = await requireAuth(req);
        const user = await db.collection("users").findOne({ id: auth.id });
        return json(req, res, 200, {
          newsletterOptIn: user?.newsletterOptIn !== false,
        });
      } catch {
        return json(req, res, 200, { newsletterOptIn: null });
      }
    }

    return json(req, res, 405, { error: "Method not allowed" });
  } catch (err) {
    return json(
      req,
      res,
      authErrorStatus(err),
      { error: clientError(err, "Newsletter subscribe failed") },
      retryAfterHeader(err),
    );
  }
}
