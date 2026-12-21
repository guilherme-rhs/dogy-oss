import { detectIconImageMime } from './page-icon-image.utils';

const bytes = (head: number[] | string, size = 16) => {
  const start =
    typeof head === 'string' ? Buffer.from(head, 'latin1') : Buffer.from(head);
  return Buffer.concat([start, Buffer.alloc(Math.max(0, size - start.length))]);
};

describe('detectIconImageMime', () => {
  it('knows real PNG, JPEG and WebP files', () => {
    expect(
      detectIconImageMime(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe('image/png');
    expect(detectIconImageMime(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(detectIconImageMime(bytes('RIFF\u0000\u0000\u0000\u0000WEBPVP8 '))).toBe(
      'image/webp',
    );
  });

  it('refuses SVG, HTML and short or empty files', () => {
    expect(detectIconImageMime(bytes('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(detectIconImageMime(bytes('<html><script>'))).toBeNull();
    expect(detectIconImageMime(Buffer.from([0x89, 0x50]))).toBeNull();
    expect(detectIconImageMime(null)).toBeNull();
  });
});
