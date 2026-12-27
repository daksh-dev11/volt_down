import { describe, expect, it } from 'vitest';
import { MAX_PHOTO_BYTES, MAX_PHOTO_WIDTH } from '../../src/lib/constants';
import { compressPhoto, type ImageCompressionDeps } from '../../src/lib/imageCompression';

function makeDeps(options: {
  sourceWidth: number;
  sourceHeight: number;
  byteSizeFor: (width: number, mimeType: string, quality: number) => number;
  supportsWebp?: boolean;
}): ImageCompressionDeps {
  const { sourceWidth, sourceHeight, byteSizeFor, supportsWebp = true } = options;
  return {
    decodeImage: async () => ({
      width: sourceWidth,
      height: sourceHeight,
      drawTo: () => undefined,
      dispose: () => undefined,
    }),
    encodeCanvas: async (width, _height, mimeType, quality) => {
      if (mimeType === 'image/webp' && !supportsWebp) {
        return new Blob([new Uint8Array(100)], { type: 'image/png' });
      }
      const size = byteSizeFor(width, mimeType, quality);
      return new Blob([new Uint8Array(size)], { type: mimeType });
    },
  };
}

describe('Image compression contract', () => {
  it('downscales images wider than 1200px to <= 1200px and encodes as image/webp < 250KB', async () => {
    const input = new Blob([new Uint8Array(900_000)], { type: 'image/jpeg' });
    const result = await compressPhoto(
      input,
      makeDeps({
        sourceWidth: 4000,
        sourceHeight: 3000,
        byteSizeFor: (w, _m, q) => Math.round(w * 120 * q),
      }),
    );

    expect(result.width).toBeLessThanOrEqual(MAX_PHOTO_WIDTH);
    expect(result.width).toBe(1200);
    expect(result.height).toBe(900);
    expect(result.mimeType).toBe('image/webp');
    expect(result.blob.size).toBeLessThan(MAX_PHOTO_BYTES);
    expect(result.compressedSize).toBe(result.blob.size);
  });

  it('never upscales images smaller than 1200px', async () => {
    const input = new Blob([new Uint8Array(40_000)], { type: 'image/png' });
    const result = await compressPhoto(
      input,
      makeDeps({
        sourceWidth: 640,
        sourceHeight: 480,
        byteSizeFor: () => 22_000,
      }),
    );

    expect(result.width).toBe(640);
    expect(result.height).toBe(480);
    expect(result.blob.size).toBeLessThan(MAX_PHOTO_BYTES);
  });

  it('falls back to image/jpeg when webp encoding is unsupported', async () => {
    const input = new Blob([new Uint8Array(500_000)], { type: 'image/jpeg' });
    const result = await compressPhoto(
      input,
      makeDeps({
        sourceWidth: 1600,
        sourceHeight: 1200,
        supportsWebp: false,
        byteSizeFor: () => 95_000,
      }),
    );

    expect(result.mimeType).toBe('image/jpeg');
    expect(result.blob.type).toBe('image/jpeg');
    expect(result.blob.size).toBeLessThan(MAX_PHOTO_BYTES);
  });

  it('iteratively lowers quality and width until size < 250KB', async () => {
    const input = new Blob([new Uint8Array(2_000_000)], { type: 'image/jpeg' });
    const result = await compressPhoto(
      input,
      makeDeps({
        sourceWidth: 2400,
        sourceHeight: 1800,
        byteSizeFor: (w, _m, q) => (w <= 960 && q <= 0.52 ? 180_000 : 320_000),
      }),
    );

    expect(result.width).toBeLessThanOrEqual(960);
    expect(result.blob.size).toBeLessThan(MAX_PHOTO_BYTES);
  });

  it('throws a clear error if image cannot be compressed under 250KB', async () => {
    const input = new Blob([new Uint8Array(3_000_000)], { type: 'image/jpeg' });
    await expect(
      compressPhoto(
        input,
        makeDeps({
          sourceWidth: 3000,
          sourceHeight: 2000,
          byteSizeFor: () => 300_000,
        }),
      ),
    ).rejects.toThrow(/250\s?KB/i);
  });
});
