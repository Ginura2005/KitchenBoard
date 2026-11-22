import { createHash, randomUUID } from "node:crypto";
import { put, head, del } from "@vercel/blob";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";

const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 1.5 * 1024 * 1024;
const MAX_EDGE = 1600;
const MIN_EDGE = 32;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export type ProcessedImage = {
  url: string;
  width: number;
  height: number;
  bytes: number;
  hash: string;
  contentType: "image/webp";
};

export function blobHostAllowlist(): string[] {
  const fromEnv = (process.env.BLOB_STORE_HOST ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [
    ...fromEnv,
    "public.blob.vercel-storage.com",
    "blob.vercel-storage.com",
  ];
}

export function isAllowedImageUrl(url: string | undefined): boolean {
  if (!url) return true;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    return blobHostAllowlist().some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
  } catch {
    return false;
  }
}

export async function processAndStoreImage(
  input: Buffer,
  userId: string,
): Promise<ProcessedImage> {
  if (!input.length) {
    throw Object.assign(new Error("Empty file"), { statusCode: 400 });
  }
  if (input.length > MAX_INPUT_BYTES) {
    throw Object.assign(new Error("File too large"), { statusCode: 400 });
  }

  const sniffed = await fileTypeFromBuffer(input);
  if (!sniffed || !ALLOWED_MIME.has(sniffed.mime)) {
    throw Object.assign(new Error("Unsupported image type"), {
      statusCode: 400,
    });
  }

  let output: Buffer;
  let width = 0;
  let height = 0;
  try {
    const result = await sharp(input, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 78, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    output = result.data;
    width = result.info.width ?? 0;
    height = result.info.height ?? 0;
  } catch {
    throw Object.assign(new Error("Could not process image"), {
      statusCode: 400,
    });
  }

  if (
    width < MIN_EDGE ||
    height < MIN_EDGE ||
    width > MAX_EDGE ||
    height > MAX_EDGE
  ) {
    throw Object.assign(new Error("Could not process image"), {
      statusCode: 400,
    });
  }
  if (output.length > MAX_OUTPUT_BYTES) {
    throw Object.assign(new Error("File too large"), { statusCode: 400 });
  }

  const hash = createHash("sha256").update(output).digest("hex");
  const pathname = `recipes/${userId}/${randomUUID()}.webp`;

  const blob = await put(pathname, output, {
    access: "public",
    contentType: "image/webp",
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });

  try {
    const metaHead = await head(blob.url, {
      token: process.env.BLOB_READ_WRITE_TOKEN,
    });
    const size = metaHead.size ?? 0;
    const ct = (metaHead.contentType ?? "").toLowerCase();
    if (!ct.includes("webp") || size !== output.length) {
      await del(blob.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
      throw Object.assign(new Error("Upload verification failed"), {
        statusCode: 500,
      });
    }
  } catch (err) {
    if (
      err &&
      typeof err === "object" &&
      "statusCode" in err &&
      (err as { statusCode: number }).statusCode === 500
    ) {
      throw err;
    }
    try {
      await del(blob.url, { token: process.env.BLOB_READ_WRITE_TOKEN });
    } catch {
      // ignore
    }
    throw Object.assign(new Error("Upload verification failed"), {
      statusCode: 500,
    });
  }

  return {
    url: blob.url,
    width,
    height,
    bytes: output.length,
    hash,
    contentType: "image/webp",
  };
}
