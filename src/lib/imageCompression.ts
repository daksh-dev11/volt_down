import { MAX_PHOTO_BYTES, MAX_PHOTO_WIDTH } from './constants';
import type { AllowedPhotoMimeType, CompressedPhoto } from './types';

export interface DecodedImage {
  width: number;
  height: number;
  drawTo: (canvas: HTMLCanvasElement, targetWidth: number, targetHeight: number) => void;
  dispose: () => void;
}

export interface ImageCompressionDeps {
  decodeImage: (file: Blob) => Promise<DecodedImage>;
  encodeCanvas: (
    width: number,
    height: number,
    mimeType: AllowedPhotoMimeType,
    quality: number,
    decoded: DecodedImage,
  ) => Promise<Blob>;
}

const QUALITY_LADDER = [0.82, 0.72, 0.62, 0.52, 0.42] as const;
const WIDTH_LADDER = [MAX_PHOTO_WIDTH, 960, 720] as const;

function computeDimensions(
  srcWidth: number,
  srcHeight: number,
  maxWidth: number,
): { width: number; height: number } {
  const safeSrcWidth = Math.max(1, Math.round(srcWidth));
  const safeSrcHeight = Math.max(1, Math.round(srcHeight));
  if (safeSrcWidth <= maxWidth) {
    return { width: safeSrcWidth, height: safeSrcHeight };
  }
  const scale = maxWidth / safeSrcWidth;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(safeSrcHeight * scale)),
  };
}

function createDefaultDeps(): ImageCompressionDeps {
  return {
    decodeImage: async (file: Blob): Promise<DecodedImage> => {
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(file);
          return {
            width: bitmap.width,
            height: bitmap.height,
            drawTo: (canvas, targetWidth, targetHeight) => {
              const ctx = canvas.getContext('2d');
              if (!ctx) throw new Error('Unable to initialize canvas context.');
              ctx.clearRect(0, 0, targetWidth, targetHeight);
              ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
            },
            dispose: () => bitmap.close(),
          };
        } catch {
          // Fall back to HTMLImageElement below
        }
      }

      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode selected image.'));
          el.src = objectUrl;
        });

        return {
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          drawTo: (canvas, targetWidth, targetHeight) => {
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Unable to initialize canvas context.');
            ctx.clearRect(0, 0, targetWidth, targetHeight);
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
          },
          dispose: () => URL.revokeObjectURL(objectUrl),
        };
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        throw err;
      }
    },
    encodeCanvas: async (width, height, mimeType, quality, decoded): Promise<Blob> => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      decoded.drawTo(canvas, width, height);

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), mimeType, quality);
      });
      if (!blob) {
        throw new Error(`Failed to encode image as ${mimeType}.`);
      }
      return blob;
    },
  };
}

export async function compressPhoto(
  file: Blob,
  customDeps?: ImageCompressionDeps,
): Promise<CompressedPhoto> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  const deps = customDeps ?? createDefaultDeps();
  const decoded = await deps.decodeImage(file);

  try {
    const initialDims = computeDimensions(decoded.width, decoded.height, MAX_PHOTO_WIDTH);
    const probeWebp = await deps.encodeCanvas(
      initialDims.width,
      initialDims.height,
      'image/webp',
      QUALITY_LADDER[0],
      decoded,
    );
    const targetMime: AllowedPhotoMimeType =
      probeWebp.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

    const triedWidths: number[] = [];
    for (const candidateMaxWidth of WIDTH_LADDER) {
      const dims = computeDimensions(decoded.width, decoded.height, candidateMaxWidth);
      if (triedWidths.includes(dims.width)) {
        continue;
      }
      triedWidths.push(dims.width);

      for (const quality of QUALITY_LADDER) {
        const blob =
          candidateMaxWidth === MAX_PHOTO_WIDTH &&
          quality === QUALITY_LADDER[0] &&
          targetMime === 'image/webp'
            ? probeWebp
            : await deps.encodeCanvas(dims.width, dims.height, targetMime, quality, decoded);

        if (blob.type === targetMime && blob.size > 0 && blob.size < MAX_PHOTO_BYTES) {
          return {
            blob,
            mimeType: targetMime,
            width: dims.width,
            height: dims.height,
            originalSize: file.size,
            compressedSize: blob.size,
          };
        }
      }
    }

    throw new Error(
      'Unable to compress image below 250KB. Please try cropping or choosing a smaller photo.',
    );
  } finally {
    decoded.dispose();
  }
}
