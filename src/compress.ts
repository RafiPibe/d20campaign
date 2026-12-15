import { fit } from "./fit";
import type { CropRect } from "./tokenCrop";

// 4096 px on the longest side keeps a battle map's text and grid readable at full zoom,
// and WebP at 0.85 usually lands a 20 MB PNG under 2 MB.
const MAX_SIDE = 4096;
const QUALITY = 0.85;

const canvasBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((r) => canvas.toBlob(r, type, QUALITY));

export async function compressImage(file: File, maxSide = MAX_SIDE) {
  const bitmap = await createImageBitmap(file);
  const { width: srcW, height: srcH } = bitmap;
  const { w, h } = fit(srcW, srcH, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  // Browsers that can't encode WebP hand back PNG; JPEG is the smaller fallback there.
  let blob = await canvasBlob(canvas, "image/webp");
  if (!blob || blob.type !== "image/webp")
    blob = await canvasBlob(canvas, "image/jpeg");
  const shrunk = w < srcW || h < srcH;
  // Keep the original when re-encoding wouldn't make it smaller and it already fits.
  const out = blob && (shrunk || blob.size < file.size) ? blob : file;
  return { blob: out, width: w, height: h };
}

/** Crop a square region from an image file and encode it (WebP, or PNG fallback for transparency). */
export async function cropImage(
  file: File,
  rect: CropRect,
  maxSide = 512,
) {
  const bitmap = await createImageBitmap(file);
  const out = Math.max(1, Math.min(maxSide, Math.round(Math.min(rect.sw, rect.sh))));
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  try {
    canvas
      .getContext("2d")!
      .drawImage(bitmap, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, out, out);
  } finally {
    bitmap.close();
  }
  let blob = await canvasBlob(canvas, "image/webp");
  if (!blob || blob.type !== "image/webp")
    blob = await canvasBlob(canvas, "image/png");
  if (!blob) throw new Error("Couldn't crop that picture");
  return { blob, width: out, height: out };
}
