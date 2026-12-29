import { Injectable } from '@angular/core';

export interface ImageCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageOutputOptions {
  width: number;
  height: number;
  maxBytes: number;
  fileName: string;
}

export type ImageProcessingErrorCode = 'unsupported' | 'read' | 'encode' | 'size';

export class ImageProcessingError extends Error {
  constructor(readonly code: ImageProcessingErrorCode) {
    super(`Image processing failed: ${code}`);
  }
}

@Injectable({ providedIn: 'root' })
export class ImageProcessingService {
  async read(file: File): Promise<HTMLImageElement> {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    } catch {
      throw new ImageProcessingError('read');
    }

    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (value, index) => bytes[index] === value,
    );
    const webp =
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    if (!jpeg && !png && !webp) throw new ImageProcessingError('unsupported');

    const url = URL.createObjectURL(file);
    try {
      return await new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          if (image.naturalWidth && image.naturalHeight) resolve(image);
          else reject(new ImageProcessingError('read'));
        };
        image.onerror = () => reject(new ImageProcessingError('read'));
        image.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async process(
    image: HTMLImageElement,
    crop: ImageCrop,
    options: ImageOutputOptions,
  ): Promise<File> {
    const { x, y, width, height } = crop;
    if (
      ![x, y, width, height, options.width, options.height, options.maxBytes].every(Number.isFinite) ||
      x < 0 || y < 0 || width <= 0 || height <= 0 ||
      x + width > image.naturalWidth || y + height > image.naturalHeight ||
      !Number.isInteger(options.width) || options.width <= 0 ||
      !Number.isInteger(options.height) || options.height <= 0 || options.maxBytes <= 0
    ) {
      throw new ImageProcessingError('encode');
    }

    const canvas = document.createElement('canvas');
    canvas.width = options.width;
    canvas.height = options.height;
    const context = canvas.getContext('2d');
    if (!context) throw new ImageProcessingError('encode');
    try {
      context.drawImage(image, x, y, width, height, 0, 0, options.width, options.height);
    } catch {
      throw new ImageProcessingError('encode');
    }

    for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
      let blob: Blob | null;
      try {
        blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/webp', quality),
        );
      } catch {
        throw new ImageProcessingError('encode');
      }
      if (!blob || !blob.size || blob.type !== 'image/webp') throw new ImageProcessingError('encode');
      if (blob.size <= options.maxBytes) {
        return new File([blob], options.fileName, { type: 'image/webp' });
      }
    }
    throw new ImageProcessingError('size');
  }
}
