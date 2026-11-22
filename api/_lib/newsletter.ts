import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { markdownishToHtml, sendBatchNewsletter } from "./email.js";

export type NewsletterStatus = "draft" | "scheduled" | "sending" | "sent";

export type NewsletterDoc = {
  id: string;
  title: string;
  subject: string;
  body: string;
  status: NewsletterStatus;
  scheduledFor?: string | null;
  sentAt?: string | null;
  recipientCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export async function listSubscribers(
  db: Db,
): Promise<{ email: string; name?: string }[]> {
  const users = await db
    .collection("users")
    .find({
      email: { $exists: true, $nin: [null, ""] },
      newsletterOptIn: { $ne: false },
    })
    .project({ email: 1, name: 1 })
    .toArray();

  const guests = await db
    .collection("newsletter_subscribers")
    .find({ status: "subscribed" })
    .project({ email: 1, name: 1 })
    .toArray();

  const map = new Map<string, { email: string; name?: string }>();
  for (const u of users) {
    const email = String(u.email || "")
      .trim()
      .toLowerCase();
    if (!email) continue;
    map.set(email, {
      email,
      name: typeof u.name === "string" ? u.name : undefined,
    });
  }
  for (const g of guests) {
    const email = String(g.email || "")
      .trim()
      .toLowerCase();
    if (!email) continue;
    if (!map.has(email)) {
      map.set(email, {
        email,
        name: typeof g.name === "string" ? g.name : undefined,
      });
    }
  }
  return [...map.values()];
}

export async function sendNewsletterNow(
  db: Db,
  newsletter: NewsletterDoc,
): Promise<{ sent: number; failed: number; skipped: boolean }> {
  const recipients = await listSubscribers(db);
  if (!recipients.length) {
    await db.collection("newsletters").updateOne(
      { id: newsletter.id },
      {
        $set: {
          status: "sent",
          sentAt: new Date().toISOString(),
          recipientCount: 0,
          updatedAt: new Date().toISOString(),
        },
      },
    );
    return { sent: 0, failed: 0, skipped: false };
  }

  await db.collection("newsletters").updateOne(
    { id: newsletter.id },
    { $set: { status: "sending", updatedAt: new Date().toISOString() } },
  );

  const result = await sendBatchNewsletter({
    recipients,
    subject: newsletter.subject,
    title: newsletter.title,
    bodyHtml: markdownishToHtml(newsletter.body),
  });

  await db.collection("newsletters").updateOne(
    { id: newsletter.id },
    {
      $set: {
        status: result.skipped ? "scheduled" : "sent",
        sentAt: result.skipped ? null : new Date().toISOString(),
        recipientCount: result.sent,
        updatedAt: new Date().toISOString(),
      },
    },
  );

  return result;
}

export function newNewsletterId(): string {
  return `nl_${randomUUID().slice(0, 12)}`;
}

export async function buildMonthlyDigestBody(db: Db): Promise<{
  title: string;
  subject: string;
  body: string;
}> {
  const monthLabel = new Date().toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const recipes = await db
    .collection("recipes")
    .find({ status: "approved" })
    .sort({ votes: -1, createdAt: -1 })
    .limit(5)
    .project({ title: 1, description: 1, id: 1, votes: 1 })
    .toArray();

  const lines =
    recipes.length === 0
      ? ["The fridge is waiting for fresh pins this month."]
      : recipes.map(
          (r, i) =>
            `${i + 1}. ${r.title} (${r.votes ?? 0} votes)\n${String(r.description || "").slice(0, 140)}`,
        );

  return {
    title: `${monthLabel} fridge digest`,
    subject: `KitchenBoard · ${monthLabel} newsletter`,
    body: `Here's what's cooking on KitchenBoard this month.\n\n${lines.join("\n\n")}\n\nOpen the fridge and pin something new.`,
  };
}
