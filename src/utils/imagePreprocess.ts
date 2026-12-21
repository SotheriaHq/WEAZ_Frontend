export interface ImagePreprocessResult {
  file: File;
  originalFile: File;
  skipped: boolean;
  reason?: string;
}

export interface ImagePreprocessOptions {
  maxSizeBytes?: number;
  preferredSizeBytes?: number;
}

const MAX_INPUT_PIXELS = 50_000_000;
const PASSTHROUGH_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAY_BE_LOSSLESS_TYPES = new Set(['image/png', 'image/webp', 'image/avif']);
const MAY_HAVE_ALPHA_TYPES = MAY_BE_LOSSLESS_TYPES;

const QUALITIES = [0.95, 0.9, 0.85, 0.8];
const LARGE_PHOTO_PIXELS = 8_000_000;
const LARGE_PHOTO_QUALITIES = [...QUALITIES, 0.7, 0.6];
const LAST_RESORT_WEBP_QUALITIES = [0.6, 0.5, 0.4];

const MAX_CONCURRENT_ENCODES = 2;
let activeEncodes = 0;
const encodeWaiters: Array<() => void> = [];
const acquireEncode = async () => {
  if (activeEncodes < MAX_CONCURRENT_ENCODES) { activeEncodes += 1; return; }
  await new Promise<void>((resolve) => encodeWaiters.push(resolve));
};
const releaseEncode = () => {
  const next = encodeWaiters.shift();
  if (next) next();
  else activeEncodes -= 1;
};

const inferImageType = (file: File) => {
  const declared = file.type.trim().toLowerCase();
  if (declared.startsWith('image/')) return declared;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const types: Record<string, string> = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
  };
  return types[extension] ?? '';
};

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

async function isLosslessWebp(blob: Blob) {
  if (blob.type !== 'image/webp') return false;
  const bytes = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
  const view = new DataView(bytes.buffer);
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const kind = String.fromCharCode(...bytes.slice(offset, offset + 4));
    if (kind === 'VP8L') return true;
    if (kind === 'VP8 ') return false;
    const length = view.getUint32(offset + 4, true);
    offset += 8 + length + (length & 1);
  }
  return false;
}

export async function preprocessImageFile(
  file: File,
  options: ImagePreprocessOptions = {},
): Promise<ImagePreprocessResult> {
  const type = inferImageType(file);
  let fallbackFile = file;
  const unchanged = (reason: string): ImagePreprocessResult => ({ file: fallbackFile, originalFile: file, skipped: true, reason });
  if (!type) return unchanged('not-image');
  if (type === 'image/gif') return unchanged('gif-preserved');
  if (typeof window === 'undefined' || typeof document === 'undefined') return unchanged('no-dom');
  const maxBytes = options.maxSizeBytes ?? Number.POSITIVE_INFINITY;
  if (!(maxBytes > 0)) throw new Error('Image upload size limit must be positive.');
  const targetBytes = Math.min(options.preferredSizeBytes ?? maxBytes, maxBytes);
  const workingFile = file.type.toLowerCase() === type ? file : new File([file], file.name, { type, lastModified: file.lastModified });
  fallbackFile = workingFile;
  await acquireEncode();
  let bitmap: ImageBitmap | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    bitmap = await createImageBitmap(workingFile);
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_INPUT_PIXELS)
      throw new Error('Image dimensions are too large. Choose a smaller image.');
    const fitsTarget = workingFile.size <= targetBytes && PASSTHROUGH_TYPES.has(type);
    const fitsCeiling = workingFile.size <= maxBytes && PASSTHROUGH_TYPES.has(type);
    if (fitsTarget && type !== 'image/png')
      return unchanged('already-optimal');
    if (fitsTarget && workingFile.size < 64 * 1024)
      return unchanged('already-optimal');
    canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return unchanged('context-unavailable');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    ctx.drawImage(bitmap, 0, 0);
    const finished = (blob: Blob): ImagePreprocessResult => {
      const extension = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
      const next = new File([blob], workingFile.name.replace(/\.[^.]+$/, '') + `.pre.${extension}`, { type: blob.type, lastModified: file.lastModified });
      return { file: next, originalFile: file, skipped: false };
    };

    if (MAY_BE_LOSSLESS_TYPES.has(type) && workingFile.size <= targetBytes * 2) {
      let blob = await canvasToBlob(canvas, 'image/webp', 1);
      if (!blob || !(await isLosslessWebp(blob))) blob = await canvasToBlob(canvas, 'image/png');
      if (blob && !['image/png', 'image/webp'].includes(blob.type)) blob = null;
      if (!blob) return unchanged('blob-failed');
      if (blob.size <= targetBytes) {
        if (fitsTarget && blob.size >= workingFile.size) return unchanged('not-smaller');
        return finished(blob);
      }
    }
    if (fitsTarget) return unchanged('original-within-upload-limit');

    const surface = canvas;
    const mayHaveAlpha = MAY_HAVE_ALPHA_TYPES.has(type);
    const encodeWebp = async (quality: number) => {
      const blob = await canvasToBlob(surface, 'image/webp', quality);
      if (!blob || blob.type === 'image/webp') return blob;
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, surface.width, surface.height);
      return canvasToBlob(surface, 'image/jpeg', quality);
    };
    const encode = (quality: number) =>
      mayHaveAlpha ? encodeWebp(quality) : canvasToBlob(surface, 'image/jpeg', quality);
    if (mayHaveAlpha && fitsCeiling) {
      const probe = await canvasToBlob(surface, 'image/webp', QUALITIES[0]);
      if (probe?.type !== 'image/webp') return unchanged('alpha-preserved');
    }

    const qualities = bitmap.width * bitmap.height >= LARGE_PHOTO_PIXELS ? LARGE_PHOTO_QUALITIES : QUALITIES;
    const floorRung = qualities.length - 1;
    let fit: Blob | null = null;
    let atFloor: Blob | null = null;
    let low = 0;
    let high = floorRung;
    for (let rung = Math.floor(high / 2); low <= high; rung = Math.floor((low + high) / 2)) {
      const blob = await encode(qualities[rung]);
      if (!blob) return unchanged('blob-failed');
      if (rung === floorRung) atFloor = blob;
      if (blob.size <= targetBytes) { fit = blob; high = rung - 1; } else low = rung + 1;
    }
    if (fit) return finished(fit);
    if (!atFloor) return unchanged('blob-failed');

    if (fitsCeiling) return unchanged('original-within-upload-limit');
    if (atFloor.size <= maxBytes) return finished(atFloor);

    for (const quality of LAST_RESORT_WEBP_QUALITIES) {
      const blob = await encodeWebp(quality);
      if (!blob) return unchanged('blob-failed');
      if (blob.size <= maxBytes) return finished(blob);
    }
    throw new Error('This image is too detailed to fit the upload limit. Choose a smaller original.');
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
    releaseEncode();
  }
}
