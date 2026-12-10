/**
 * Compresses static raster images (PNG, JPEG, BMP) to WebP in the browser
 * before uploading, dramatically reducing storage size and egress bandwidth.
 * Videos, audio, SVGs, GIFs, and already-small WebPs are returned untouched.
 */
export async function compressImageToWebp(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<File> {
  const { maxDimension = 2048, quality = 0.82 } = options;

  // Only convert static raster images (skip video, audio, gif, svg, etc.)
  const convertibleTypes = ["image/png", "image/jpeg", "image/jpg", "image/bmp"];
  if (!convertibleTypes.includes(file.type.toLowerCase())) {
    return file;
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;

    if (width > maxDimension || height > maxDimension) {
      const scale = maxDimension / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );

    // Fallback to original if encoding failed or didn't actually save space
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^/.]+$/, "");
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
