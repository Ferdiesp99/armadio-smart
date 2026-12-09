export const PHOTO_MAX_SIDE = 1280;
export const PHOTO_QUALITY = 0.7;

/** Target size that fits within `maxSide` keeping the aspect ratio; never upscales. */
export function fitWithin(
  width: number,
  height: number,
  maxSide = PHOTO_MAX_SIDE,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/* v8 ignore start -- needs real canvas/image decoding, covered by manual testing */
/** Compresses a photo to JPEG (max side 1280 px, quality ≈ 0.7). */
export async function compressImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas non disponibile');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Compressione non riuscita'))),
      'image/jpeg',
      PHOTO_QUALITY,
    );
  });
}
/* v8 ignore stop */
