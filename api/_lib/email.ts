import { Resend } from "resend";

const APP_URL =
  process.env.APP_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://kitchen-board-snowy.vercel.app");

const FROM =
  process.env.EMAIL_FROM ||
  "KitchenBoard <onboarding@resend.dev>";

let client: Resend | null | undefined;

function getResend(): Resend | null {
  if (client !== undefined) return client;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    client = null;
    return null;
  }
  client = new Resend(key);
  return client;
}

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export function appUrl(path = "/"): string {
  const base = APP_URL.replace(/\/$/, "");
  return path.startsWith("/") ? `${base}${path}` : `${base}/${path}`;
}

async function send(opts: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<{ ok: boolean; id?: string; skipped?: boolean; error?: string }> {
  const resend = getResend();
  if (!resend) {
    console.warn("[email] RESEND_API_KEY missing — skip send:", opts.subject);
    return { ok: false, skipped: true, error: "Email not configured" };
  }
  try {
    const { data, error } = await resend.emails.send({
      from: FROM,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
    if (error) {
      console.error("[email] send failed", error);
      return { ok: false, error: error.message };
    }
    return { ok: true, id: data?.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Send failed";
    console.error("[email] send threw", message);
    return { ok: false, error: message };
  }
}

function shell(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#f6f1e7;font-family:Georgia,'Times New Roman',serif;color:#2c2418;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f1e7;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:560px;background:#fffdf8;border:1px solid #e4d9c5;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#3d6b4f;padding:20px 28px;">
          <p style="margin:0;font-size:22px;font-weight:700;color:#fff;">KitchenBoard</p>
          <p style="margin:4px 0 0;font-size:13px;color:#d7ecdd;">${title}</p>
        </td></tr>
        <tr><td style="padding:28px;">${bodyHtml}</td></tr>
        <tr><td style="padding:16px 28px 24px;border-top:1px solid #eee4d4;font-size:12px;color:#7a6f5f;">
          You’re getting this because you use KitchenBoard.
          <a href="${appUrl("/")}" style="color:#3d6b4f;">Open the fridge</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export async function sendWelcomeEmail(input: {
  to: string;
  name: string;
}): Promise<{ ok: boolean; skipped?: boolean }> {
  const first = input.name.split(" ")[0] || "cook";
  return send({
    to: input.to,
    subject: "Welcome to the KitchenBoard fridge",
    html: shell(
      "You’re in",
      `<p style="margin:0 0 12px;font-size:18px;">Hey ${escapeHtml(first)},</p>
       <p style="margin:0 0 16px;line-height:1.5;">Your account is ready. Pin recipes, vote on community plates, and earn kitchen credits each day.</p>
       <p style="margin:0 0 20px;"><a href="${appUrl("/commit")}" style="display:inline-block;background:#3d6b4f;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;">Add your first recipe</a></p>
       <p style="margin:0;font-size:13px;color:#7a6f5f;">Tip: admins review new pins before they go live on the fridge.</p>`,
    ),
    text: `Hey ${first}, welcome to KitchenBoard. Start here: ${appUrl("/commit")}`,
  });
}

export async function sendLoginEmail(input: {
  to: string;
  name: string;
  whenIso?: string;
}): Promise<{ ok: boolean; skipped?: boolean }> {
  const when = input.whenIso
    ? new Date(input.whenIso).toUTCString()
    : new Date().toUTCString();
  const first = input.name.split(" ")[0] || "cook";
  return send({
    to: input.to,
    subject: "New KitchenBoard sign-in",
    html: shell(
      "Sign-in notice",
      `<p style="margin:0 0 12px;font-size:18px;">Hi ${escapeHtml(first)},</p>
       <p style="margin:0 0 16px;line-height:1.5;">Someone just signed into your KitchenBoard account.</p>
       <p style="margin:0 0 8px;"><strong>When (UTC):</strong> ${escapeHtml(when)}</p>
       <p style="margin:0 0 16px;font-size:13px;color:#7a6f5f;">If this was you, no action needed. If not, secure your Google account and reply to this email once domain mail is set up.</p>
       <p style="margin:0;"><a href="${appUrl("/profile")}" style="color:#3d6b4f;">Open your profile</a></p>`,
    ),
    text: `Hi ${first}, new KitchenBoard sign-in at ${when}. Profile: ${appUrl("/profile")}`,
  });
}

export async function sendNewsletterEmail(input: {
  to: string | string[];
  subject: string;
  title: string;
  bodyHtml: string;
}): Promise<{ ok: boolean; skipped?: boolean; id?: string; error?: string }> {
  const html = shell(
    input.title,
    `${input.bodyHtml}
     <p style="margin:24px 0 0;font-size:12px;color:#7a6f5f;">
       <a href="${appUrl("/profile")}" style="color:#3d6b4f;">Manage email preferences</a>
     </p>`,
  );
  return send({
    to: input.to,
    subject: input.subject,
    html,
    text: `${input.title}\n\nRead online: ${appUrl("/")}`,
  });
}

export async function sendBatchNewsletter(input: {
  recipients: { email: string; name?: string }[];
  subject: string;
  title: string;
  bodyHtml: string;
}): Promise<{ sent: number; failed: number; skipped: boolean }> {
  if (!emailConfigured()) {
    return { sent: 0, failed: 0, skipped: true };
  }
  let sent = 0;
  let failed = 0;
  // Resend allows batching; keep chunks small for hobby plans.
  const chunkSize = 50;
  for (let i = 0; i < input.recipients.length; i += chunkSize) {
    const chunk = input.recipients.slice(i, i + chunkSize);
    const result = await sendNewsletterEmail({
      to: chunk.map((r) => r.email),
      subject: input.subject,
      title: input.title,
      bodyHtml: input.bodyHtml,
    });
    if (result.ok) sent += chunk.length;
    else failed += chunk.length;
  }
  return { sent, failed, skipped: false };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Escape user HTML for newsletter drafts — allow basic tags only via plain paragraphs. */
export function markdownishToHtml(body: string): string {
  const paragraphs = body
    .trim()
    .split(/\n{2,}/)
    .map((p) => {
      const line = escapeHtml(p).replace(/\n/g, "<br/>");
      return `<p style="margin:0 0 14px;line-height:1.55;">${line}</p>`;
    });
  return paragraphs.join("") || "<p>Hello from the KitchenBoard fridge.</p>";
}
