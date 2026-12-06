import { fit } from "./fit";

// 4096 px on the longest side keeps a battle map's text and grid readable at full zoom,
// and WebP at 0.85 usually lands a 20 MB PNG under 2 MB.
const MAX_SIDE = 4096;
const QUALITY = 0.85;

export async function compressImage(file: File, maxSide = MAX_SIDE) {
  const bitmap = await createImageBitmap(file);
  const { width: srcW, height: srcH } = bitmap;
  const { w, h } = fit(srcW, srcH, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((r) => canvas.toBlob(r, type, QUALITY));
  // Browsers that can't encode WebP hand back PNG; JPEG is the smaller fallback there.
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  const shrunk = w < srcW || h < srcH;
  // Keep the original when re-encoding wouldn't make it smaller and it already fits.
  const out = blob && (shrunk || blob.size < file.size) ? blob : file;
  return { blob: out, width: w, height: h };
}
