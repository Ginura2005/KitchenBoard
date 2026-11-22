import { createClerkClient, verifyToken } from "@clerk/backend";
import type { VercelRequest } from "@vercel/node";
import type { User, UserRole } from "../../src/types/recipe.js";
import { getDb } from "./mongo.js";

export type AuthUser = User & {
  email?: string;
  credits?: number;
  creditsResetAt?: string;
};

const DEFAULT_CREDITS = 20;
const clerkUserCache = new Map<
  string,
  { at: number; user: Awaited<ReturnType<ReturnType<typeof createClerkClient>["users"]["getUser"]>> }
>();

function adminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

function roleForEmail(email: string | undefined): UserRole {
  if (email && adminEmails().has(email.toLowerCase())) return "admin";
  return "member";
}

function handleFrom(name: string, email?: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 24) ||
    email?.split("@")[0]?.toLowerCase().replace(/[^a-z0-9_]/g, "") ||
    "cook";
  return `@${base}`;
}

function authorizedParties(): string[] {
  const extra = (process.env.CLERK_AUTHORIZED_PARTIES ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const list = [
    "https://kitchen-board-snowy.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    ...extra,
  ];
  if (process.env.VERCEL_URL) {
    list.push(`https://${process.env.VERCEL_URL}`);
  }
  return [...new Set(list)];
}

function utcDayStartIso(): string {
  const d = new Date();
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  ).toISOString();
}

export function withFreshCredits(user: {
  credits?: number;
  creditsResetAt?: string;
  role?: UserRole;
}): { credits: number; creditsResetAt: string } {
  if (user.role === "admin") {
    return { credits: 9999, creditsResetAt: utcDayStartIso() };
  }
  const today = utcDayStartIso();
  if (!user.creditsResetAt || user.creditsResetAt < today) {
    return { credits: DEFAULT_CREDITS, creditsResetAt: today };
  }
  return {
    credits: typeof user.credits === "number" ? user.credits : DEFAULT_CREDITS,
    creditsResetAt: user.creditsResetAt,
  };
}

export async function requireAuth(
  req: VercelRequest,
): Promise<{ auth: AuthUser; clerkUserId: string; isNew: boolean }> {
  const header = req.headers.authorization;
  const token =
    typeof header === "string" && header.startsWith("Bearer ")
      ? header.slice(7)
      : null;

  if (!token) {
    throw Object.assign(new Error("Sign in required"), { statusCode: 401 });
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw Object.assign(new Error("CLERK_SECRET_KEY is not configured"), {
      statusCode: 503,
    });
  }

  let clerkUserId: string;
  try {
    const payload = await verifyToken(token, {
      secretKey,
      authorizedParties: authorizedParties(),
    });
    clerkUserId = payload.sub;
    if (!clerkUserId) throw new Error("No subject in token");
  } catch {
    throw Object.assign(new Error("Invalid or expired session"), {
      statusCode: 401,
    });
  }

  const clerk = createClerkClient({ secretKey });
  const cached = clerkUserCache.get(clerkUserId);
  let clerkUser =
    cached && Date.now() - cached.at < 60_000 ? cached.user : null;
  if (!clerkUser) {
    clerkUser = await clerk.users.getUser(clerkUserId);
    clerkUserCache.set(clerkUserId, { at: Date.now(), user: clerkUser });
  }

  const email =
    clerkUser.primaryEmailAddress?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress;
  const name =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    email?.split("@")[0] ||
    "Kitchen cook";
  const avatar = clerkUser.imageUrl || undefined;
  const role = roleForEmail(email);

  const db = await getDb();
  const users = db.collection("users");
  const existing = await users.findOne({ id: clerkUserId });
  const isNew = !existing;
  const creditState = withFreshCredits({
    credits: existing?.credits as number | undefined,
    creditsResetAt: existing?.creditsResetAt as string | undefined,
    role,
  });

  const doc: AuthUser = {
    id: clerkUserId,
    name,
    handle: (existing?.handle as string) || handleFrom(name, email),
    avatar,
    role,
    reputation: (existing?.reputation as number) ?? 0,
    bio: (existing?.bio as string) || "Signed in with Google via KitchenBoard.",
    badges: (existing?.badges as string[]) ?? [],
    followers: (existing?.followers as number) ?? 0,
    following: (existing?.following as number) ?? 0,
    email,
    credits: creditState.credits,
    creditsResetAt: creditState.creditsResetAt,
  };

  await users.updateOne(
    { id: clerkUserId },
    {
      $set: {
        id: doc.id,
        name: doc.name,
        handle: doc.handle,
        avatar: doc.avatar,
        role: doc.role,
        email: doc.email,
        credits: doc.credits,
        creditsResetAt: doc.creditsResetAt,
        updatedAt: new Date().toISOString(),
      },
      $setOnInsert: {
        reputation: doc.reputation,
        bio: doc.bio,
        badges: doc.badges,
        followers: doc.followers,
        following: doc.following,
        newsletterOptIn: true,
        createdAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  );

  return { auth: doc, clerkUserId, isNew };
}

export async function spendCredits(
  userId: string,
  amount: number,
  role: UserRole,
): Promise<number> {
  if (role === "admin") return 9999;
  const db = await getDb();
  const users = db.collection("users");
  const existing = await users.findOne({ id: userId });
  const fresh = withFreshCredits({
    credits: existing?.credits as number | undefined,
    creditsResetAt: existing?.creditsResetAt as string | undefined,
    role,
  });
  if (fresh.credits < amount) {
    throw Object.assign(new Error("Not enough kitchen credits"), {
      statusCode: 402,
    });
  }
  const next = fresh.credits - amount;
  await users.updateOne(
    { id: userId },
    {
      $set: {
        credits: next,
        creditsResetAt: fresh.creditsResetAt,
        updatedAt: new Date().toISOString(),
      },
    },
  );
  return next;
}

export function authErrorStatus(err: unknown): number {
  if (
    err &&
    typeof err === "object" &&
    "statusCode" in err &&
    typeof (err as { statusCode: unknown }).statusCode === "number"
  ) {
    return (err as { statusCode: number }).statusCode;
  }
  return 500;
}

export function retryAfterHeader(err: unknown): Record<string, string> | undefined {
  if (
    err &&
    typeof err === "object" &&
    "retryAfter" in err &&
    typeof (err as { retryAfter: unknown }).retryAfter === "number"
  ) {
    return { "Retry-After": String((err as { retryAfter: number }).retryAfter) };
  }
  return undefined;
}
