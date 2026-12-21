// Dogy: checks for the picture icon of a top-level page.

export const ICON_IMAGE_MAX_BYTES = 1024 * 1024;

/**
 * Reads the first bytes of a file and returns the image type they belong
 * to, or null. Only PNG, JPEG and WebP pass: the name or the declared type
 * of an upload is not enough to trust it as a picture.
 */
export function detectIconImageMime(buffer?: Buffer | null): string | null {
  if (!buffer || buffer.length < 12) return null;
  if (
    buffer[0] === 0x89 &&
    buffer.toString('latin1', 1, 4) === 'PNG' &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.toString('latin1', 0, 4) === 'RIFF' &&
    buffer.toString('latin1', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}
