/** The longest side a stored picture has: enough to zoom into a chart. */
export const pictureSide = 1600;

export class NotAPicture extends Error {}

/**
 * Drawn again in the browser before it is sent: smaller, on white, and without
 * the file's hidden data, such as the place where a photo was taken.
 */
export async function preparePicture(file: Blob) {
  const image = await createImageBitmap(file).catch(() => { throw new NotAPicture(); });
  const scale = Math.min(1, pictureSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  const width = canvas.width = Math.max(1, Math.round(image.width * scale));
  const height = canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  image.close();
  const encode = (type: string) => new Promise<Blob | null>(done => canvas.toBlob(done, type, .9));
  let blob = await encode("image/webp");
  // A browser that cannot write WebP gives a PNG instead.
  if (blob?.type !== "image/webp") blob = await encode("image/jpeg");
  if (!blob) throw new Error("The picture could not be drawn.");
  return { blob, width, height };
}
