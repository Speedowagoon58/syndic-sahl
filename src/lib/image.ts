import type { ChangeEvent } from "react";

/**
 * Compresses mobile camera receipt photos client-side via Canvas so they stay fast on 4G
 * and fit comfortably in localStorage during MVP/demo mode.
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 1000,
  quality = 0.72
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Invalid image read result"));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });

  if (typeof window === "undefined") return rawUrl;

  return new Promise<string>((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      // long till receipts keep a readable width but stay under the server's size limit
      const scale = Math.min(1, maxWidth / img.width, (maxWidth * 2.4) / img.height);
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(rawUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error("Unreadable image"));
    img.src = rawUrl;
  });
}

/** Reads the photo picked in a file field. Returns null, after calling `onUnreadable`, if it can't be opened. */
export async function readChosenPhoto(
  event: ChangeEvent<HTMLInputElement>,
  onUnreadable: () => void
): Promise<string | null> {
  const input = event.target;
  const file = input.files?.[0];
  if (!file) return null;
  try {
    return await compressImageToDataUrl(file);
  } catch {
    onUnreadable();
    return null;
  } finally {
    input.value = "";
  }
}
