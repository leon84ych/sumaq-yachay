import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImageProcessingError, ImageProcessingService } from './image-processing.service';

describe('ImageProcessingService', () => {
  const service = new ImageProcessingService();

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('checks image bytes, loads dimensions, and revokes the temporary URL', async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff]);
    const file = new File([bytes], 'image', { type: 'application/octet-stream' });
    const header = new Blob([bytes]);
    Object.defineProperty(header, 'arrayBuffer', { value: async () => bytes.buffer });
    vi.spyOn(file, 'slice').mockReturnValue(header);
    const revoke = vi.fn();
    const browserUrl = URL;
    vi.stubGlobal('URL', class extends browserUrl {
      static override createObjectURL() { return 'blob:source'; }
      static override revokeObjectURL = revoke;
    });
    vi.stubGlobal('Image', class {
      naturalWidth = 900;
      naturalHeight = 600;
      onload: (() => void) | null = null;
      set src(_value: string) { this.onload?.(); }
    });

    const image = await service.read(file);
    expect(image.naturalWidth).toBe(900);
    expect(image.naturalHeight).toBe(600);
    expect(revoke).toHaveBeenCalledWith('blob:source');
  });

  it('rejects unsupported image contents even when the MIME type claims JPEG', async () => {
    const file = new File(['invalid'], 'fake.jpg', { type: 'image/jpeg' });
    const header = new Blob(['invalid']);
    Object.defineProperty(header, 'arrayBuffer', {
      value: async () => new TextEncoder().encode('invalid').buffer,
    });
    vi.spyOn(file, 'slice').mockReturnValue(header);
    await expect(service.read(file)).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('crops and resizes to WebP, retrying compression to meet the byte limit', async () => {
    const drawImage = vi.fn();
    const context: CanvasRenderingContext2D = Object.create(null);
    context.drawImage = drawImage;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    const outputSize: number[] = [];
    const encoder = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      function (this: HTMLCanvasElement, callback, _type, quality) {
        outputSize.splice(0, outputSize.length, this.width, this.height);
        const bytes = new Uint8Array(quality === 0.9 ? 20 : 5);
        callback(new Blob([bytes], { type: 'image/webp' }));
      },
    );
    const image = new Image();
    Object.defineProperties(image, {
      naturalWidth: { value: 800 },
      naturalHeight: { value: 600 },
    });
    const file = await service.process(
      image,
      { x: 100, y: 50, width: 400, height: 400 },
      { width: 512, height: 512, maxBytes: 10, fileName: 'profile.webp' },
    );

    expect(drawImage).toHaveBeenCalledWith(image, 100, 50, 400, 400, 0, 0, 512, 512);
    expect(encoder).toHaveBeenCalledTimes(2);
    expect(encoder.mock.calls[0][1]).toBe('image/webp');
    expect(file.type).toBe('image/webp');
    expect(file.name).toBe('profile.webp');
    expect(file.size).toBe(5);
    expect(outputSize).toEqual([512, 512]);
  });

  it('rejects browsers that cannot encode WebP', async () => {
    const context: CanvasRenderingContext2D = Object.create(null);
    context.drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
      callback(new Blob(['png'], { type: 'image/png' })),
    );
    const image = new Image();
    Object.defineProperties(image, {
      naturalWidth: { value: 20 },
      naturalHeight: { value: 20 },
    });
    await expect(service.process(
      image,
      { x: 0, y: 0, width: 20, height: 20 },
      { width: 512, height: 512, maxBytes: 100, fileName: 'profile.webp' },
    )).rejects.toEqual(new ImageProcessingError('encode'));
  });

  it('rejects a WebP that remains larger than the requested byte limit', async () => {
    const context: CanvasRenderingContext2D = Object.create(null);
    context.drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
      callback(new Blob(['too large'], { type: 'image/webp' })),
    );
    const image = new Image();
    Object.defineProperties(image, {
      naturalWidth: { value: 20 },
      naturalHeight: { value: 20 },
    });
    await expect(service.process(
      image,
      { x: 0, y: 0, width: 20, height: 20 },
      { width: 512, height: 512, maxBytes: 2, fileName: 'profile.webp' },
    )).rejects.toEqual(new ImageProcessingError('size'));
  });
});
