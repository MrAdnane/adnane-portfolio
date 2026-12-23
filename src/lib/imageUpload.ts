// Client-side image preparation for admin uploads (project
// screenshots, certificate images). A phone photo can be 5 MB;
// storing that as a data URI would bloat the database and slow the
// public page. So the browser downscales to at most 1600px on the
// long side and re-encodes as JPEG before sending. The server still
// re-validates type signature and size — this is UX, not security.

export const IMAGE_MAX_DIM = 1600;
export const IMAGE_MAX_BYTES = 1500 * 1024;

/** Scale (w, h) down to fit maxDim on the long side, never upscale. */
export function fitDimensions(
  width: number,
  height: number,
  maxDim = IMAGE_MAX_DIM
): { width: number; height: number } {
  if (width <= maxDim && height <= maxDim) return { width, height };
  const scale = maxDim / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image. Use a JPG, PNG or WebP file.'));
    };
    img.src = url;
  });
}

/**
 * Turn a picked file into a downscaled JPEG data URI ready to send
 * to the API. Throws with a clear message for non-images.
 */
export async function fileToImageDataUri(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Use a JPG, PNG or WebP image.');
  }
  const img = await loadImage(file);
  let { width, height } = fitDimensions(img.naturalWidth, img.naturalHeight);
  // Encode, stepping quality/size down until under the server cap.
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is not available in this browser.');
    // White backing so transparent PNGs do not turn black as JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const quality = [0.87, 0.78, 0.68, 0.58][attempt];
    const dataUri = canvas.toDataURL('image/jpeg', quality);
    const bytes = Math.floor((dataUri.length - dataUri.indexOf(',') - 1) * 0.75);
    if (bytes <= IMAGE_MAX_BYTES) return dataUri;
    ({ width, height } = fitDimensions(width, height, Math.round(Math.max(width, height) * 0.75)));
  }
  throw new Error('That image is too large even after compression. Try a smaller one.');
}
