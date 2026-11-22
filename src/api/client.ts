import type {
  AppNotification,
  Recipe,
  RecipeDraft,
  User,
  VoteDirection,
} from "../types/recipe";

type TokenGetter = () => Promise<string | null>;

let getTokenFn: TokenGetter | null = null;

export function setAuthTokenGetter(fn: TokenGetter | null) {
  getTokenFn = fn;
}

async function api<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const { auth = false, headers: initHeaders, ...rest } = options;
  const headers = new Headers(initHeaders);
  if (
    rest.body &&
    !headers.has("Content-Type") &&
    !(rest.body instanceof Blob) &&
    !(rest.body instanceof ArrayBuffer)
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (auth) {
    const token = getTokenFn ? await getTokenFn() : null;
    if (!token) throw new Error("Sign in required");
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, { ...rest, headers });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function fetchMe(): Promise<User> {
  const data = await api<{ user: User }>("/api/me", { auth: true });
  return data.user;
}

export async function pingLogin(): Promise<User> {
  const data = await api<{ user: User }>("/api/me", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ event: "login" }),
  });
  return data.user;
}

export async function updateNewsletterOptIn(
  newsletterOptIn: boolean,
): Promise<User> {
  const data = await api<{ user: User }>("/api/me", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ newsletterOptIn }),
  });
  return data.user;
}

export async function subscribeNewsletter(
  email: string,
  name?: string,
): Promise<void> {
  await api("/api/newsletter", {
    method: "POST",
    body: JSON.stringify({ email, name, action: "subscribe" }),
  });
}

export type Newsletter = {
  id: string;
  title: string;
  subject: string;
  body: string;
  status: "draft" | "scheduled" | "sending" | "sent";
  scheduledFor?: string | null;
  sentAt?: string | null;
  recipientCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export async function fetchAdminNewsletters(): Promise<{
  newsletters: Newsletter[];
  subscriberCount: number;
  emailConfigured: boolean;
}> {
  return api("/api/newsletter?admin=1", { auth: true });
}

export async function createNewsletter(input: {
  title: string;
  subject: string;
  body: string;
  status?: "draft" | "scheduled";
}): Promise<Newsletter> {
  const data = await api<{ newsletter: Newsletter }>(
    "/api/newsletter?admin=1",
    {
      method: "POST",
      auth: true,
      body: JSON.stringify(input),
    },
  );
  return data.newsletter;
}

export async function updateNewsletter(input: {
  id: string;
  title?: string;
  subject?: string;
  body?: string;
  status?: "draft" | "scheduled";
  scheduledFor?: string | null;
}): Promise<Newsletter> {
  const data = await api<{ newsletter: Newsletter }>(
    "/api/newsletter?admin=1",
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(input),
    },
  );
  return data.newsletter;
}

export async function sendNewsletter(id: string): Promise<{
  newsletter: Newsletter | null;
  result: { sent: number; failed: number; skipped: boolean };
}> {
  return api("/api/newsletter?admin=1", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ action: "send", id }),
  });
}

export async function deleteNewsletter(id: string): Promise<void> {
  await api(`/api/newsletter?admin=1&id=${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function fetchUsers(): Promise<User[]> {
  const data = await api<{ users: User[] }>("/api/users");
  return data.users;
}

export type RecipeListResult = {
  recipes: Recipe[];
  total: number;
  limit: number;
  skip: number;
};

export async function fetchRecipes(options?: {
  status?: string;
  limit?: number;
  skip?: number;
  auth?: boolean;
}): Promise<RecipeListResult> {
  const params = new URLSearchParams();
  if (options?.status) params.set("status", options.status);
  if (options?.limit != null) params.set("limit", String(options.limit));
  if (options?.skip != null) params.set("skip", String(options.skip));
  const q = params.toString() ? `?${params}` : "";
  return api<RecipeListResult>(`/api/recipes${q}`, {
    auth: options?.auth ?? false,
  });
}

export async function fetchRecipe(id: string): Promise<Recipe> {
  const data = await api<{ recipe: Recipe }>(
    `/api/recipes/${encodeURIComponent(id)}`,
  );
  return data.recipe;
}

export async function createRecipe(draft: RecipeDraft): Promise<Recipe> {
  const data = await api<{ recipe: Recipe }>("/api/recipes", {
    method: "POST",
    auth: true,
    body: JSON.stringify(draft),
  });
  return data.recipe;
}

export async function patchRecipe(
  id: string,
  action: "approve" | "reject" | "delete",
): Promise<Recipe | null> {
  const data = await api<{ recipe?: Recipe; ok?: boolean }>(
    `/api/recipes/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ action }),
    },
  );
  return data.recipe ?? null;
}

export async function uploadRecipeImage(
  blob: Blob,
  contentType = "image/webp",
): Promise<{ url: string; width: number; height: number; bytes: number }> {
  return api("/api/upload", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": contentType },
    body: blob,
  });
}

export async function fetchVotes(): Promise<Record<string, VoteDirection>> {
  const data = await api<{ votes: Record<string, VoteDirection> }>("/api/votes", {
    auth: true,
  });
  return data.votes;
}

export async function postVote(
  recipeId: string,
  direction: VoteDirection,
): Promise<{ votes: Record<string, VoteDirection>; recipeVotes: number }> {
  return api("/api/votes", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ recipeId, direction }),
  });
}

export async function fetchSaves(): Promise<string[]> {
  const data = await api<{ savedIds: string[] }>("/api/saves", { auth: true });
  return data.savedIds;
}

export async function toggleSaveApi(
  recipeId: string,
): Promise<{ savedIds: string[]; saveCount: number }> {
  return api("/api/saves", {
    method: "POST",
    auth: true,
    body: JSON.stringify({ recipeId }),
  });
}

export async function fetchNotifications(): Promise<AppNotification[]> {
  const data = await api<{ notifications: AppNotification[] }>(
    "/api/notifications",
    { auth: true },
  );
  return data.notifications;
}

export async function markNotificationsRead(): Promise<void> {
  await api("/api/notifications", {
    method: "PATCH",
    auth: true,
  });
}

export async function checkHealth(): Promise<{ ok: boolean }> {
  try {
    return await api("/api/health");
  } catch {
    return { ok: false };
  }
}
