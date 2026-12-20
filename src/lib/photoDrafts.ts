/** Photos are stored at most this many pixels on the long edge. */
export const MAX_PHOTO_EDGE = 1600;

/** The size an image of width x height gets when its long edge is capped at `max`. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Returns a copy of `list` with the entry at `from` moved to `to`; out-of-range moves change nothing. */
export function movePhoto<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from < 0 || from >= list.length) return list.slice();
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** Resizes an image file in the browser to MAX_PHOTO_EDGE on the long edge, as JPEG. */
export async function resizeToJpeg(file: Blob, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_PHOTO_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser can't resize images.");
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't resize the image."))), "image/jpeg", quality)
    );
  } finally {
    bitmap.close();
  }
}
