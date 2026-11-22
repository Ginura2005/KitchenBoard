/** Client-side image prepare: decode, resize, export WebP/JPEG before upload. */

const MAX_EDGE = 1600;
const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const ACCEPT = new Set(["image/jpeg", "image/png", "image/webp"]);

export type PreparedImage = {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  bytes: number;
  contentType: string;
};

export async function prepareRecipeImage(file: File): Promise<PreparedImage> {
  if (!ACCEPT.has(file.type)) {
    throw new Error("Use JPEG, PNG, or WebP photos only.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Photo is too large (max 8MB before compression).");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Could not process image");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not process image"))),
      "image/webp",
      0.75,
    );
  });

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width,
    height,
    bytes: blob.size,
    contentType: "image/webp",
  };
}
