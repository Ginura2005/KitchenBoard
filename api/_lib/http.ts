import type { VercelRequest, VercelResponse } from "@vercel/node";

const DEFAULT_ORIGINS = [
  "https://kitchen-board-snowy.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function allowedOrigins(): string[] {
  const extra = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

function isOriginAllowed(origin: string | undefined): boolean {
  if (!origin) return true;
  if (allowedOrigins().includes(origin)) return true;
  try {
    const host = new URL(origin).hostname;
    if (host.endsWith(".vercel.app")) return true;
  } catch {
    return false;
  }
  return false;
}

export function setCors(req: VercelRequest, res: VercelResponse): void {
  const origin = req.headers.origin;
  if (typeof origin === "string" && isOriginAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET,POST,PATCH,PUT,DELETE,OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization",
  );
}

export function handleOptions(
  req: VercelRequest,
  res: VercelResponse,
): boolean {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

export function json(
  req: VercelRequest,
  res: VercelResponse,
  status: number,
  body: unknown,
  extraHeaders?: Record<string, string>,
): void {
  setCors(req, res);
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }
  }
  res.status(status).json(body);
}

export function clientError(
  err: unknown,
  fallback = "Something went wrong",
): string {
  if (process.env.NODE_ENV !== "production" && err instanceof Error) {
    return err.message || fallback;
  }
  if (
    err &&
    typeof err === "object" &&
    "statusCode" in err &&
    typeof (err as { statusCode: unknown }).statusCode === "number"
  ) {
    const code = (err as { statusCode: number }).statusCode;
    if (code === 401) return "Sign in required";
    if (code === 403) return "Not allowed";
    if (code === 404) return "Not found";
    if (code === 429) return "Too many requests — slow down";
    if (code === 402) return "Not enough kitchen credits";
  }
  if (err instanceof Error) {
    const safe = [
      "Sign in required",
      "Not allowed",
      "Admin only",
      "Missing Authorization bearer token",
      "Invalid or expired session",
      "title is required",
      "ingredients required",
      "instructions required",
      "recipeId and direction required",
      "recipeId required",
      "File too large",
      "Unsupported image type",
      "Could not process image",
      "Image URL not allowed",
      "Not enough kitchen credits",
      "Too many requests — slow down",
    ];
    if (safe.includes(err.message)) return err.message;
  }
  return fallback;
}

/** @deprecated use clientError */
export function errorMessage(err: unknown, fallback: string): string {
  return clientError(err, fallback);
}

export function requireStringId(
  value: unknown,
  field = "id",
): string {
  if (typeof value !== "string" || !value.trim() || value.length > 128) {
    throw Object.assign(new Error(`Invalid ${field}`), { statusCode: 400 });
  }
  return value.trim();
}
