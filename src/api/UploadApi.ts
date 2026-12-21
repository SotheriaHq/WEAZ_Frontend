import { apiClient } from './httpClient';
import { WEB_UPLOAD_POLICIES, type UploadPolicy } from '@/utils/uploadValidation';
import { fingerprintFileBytes, readBlobBytes } from '@/utils/imageByteSniff';
import { preprocessImageFile } from '@/utils/imagePreprocess';

const SERVER_IMAGE_TRANSCODE_TIMEOUT_MS = 90_000;

const MAX_CONCURRENT_TRANSCODES = 2;

const MAX_CACHED_NORMALIZED_BLOBS = 24;

const NORMALIZED_IMAGE_MAX_WIDTH = 2048;
const NORMALIZED_IMAGE_QUALITY = 99;
const NORMALIZED_IMAGE_MAX_BYTES = WEB_UPLOAD_POLICIES.designMedia.maxSizeBytes;
const NORMALIZED_IMAGE_TARGET_BYTES = WEB_UPLOAD_POLICIES.designMedia.preferredSizeBytes;

export type ImageTranscodeOptions = {
  maxWidth: number;
  quality: number;
  maxBytes: number;
  targetBytes: number;
};

const CANONICAL_TRANSCODE_OPTIONS: ImageTranscodeOptions = {
  maxWidth: NORMALIZED_IMAGE_MAX_WIDTH,
  quality: NORMALIZED_IMAGE_QUALITY,
  maxBytes: NORMALIZED_IMAGE_MAX_BYTES,
  targetBytes: NORMALIZED_IMAGE_TARGET_BYTES,
};

const fileCacheKey = async (file: File, options: ImageTranscodeOptions) =>
  [
    file.name,
    file.size,
    file.lastModified,
    await fingerprintFileBytes(file),
    options.maxWidth,
    options.quality,
    options.maxBytes,
    options.targetBytes,
  ].join(':');

let activeTranscodes = 0;
const transcodeQueue: Array<() => void> = [];

const acquireTranscodeSlot = (): Promise<void> =>
  new Promise((resolve) => {
    if (activeTranscodes < MAX_CONCURRENT_TRANSCODES) {
      activeTranscodes += 1;
      resolve();
      return;
    }
    transcodeQueue.push(() => {
      activeTranscodes += 1;
      resolve();
    });
  });

const releaseTranscodeSlot = () => {
  activeTranscodes = Math.max(0, activeTranscodes - 1);
  const next = transcodeQueue.shift();
  if (next) next();
};

const inFlightTranscodes = new Map<string, Promise<Blob>>();
const resolvedTranscodes = new Map<string, Blob>();

const rememberResolvedBlob = (key: string, blob: Blob) => {
  resolvedTranscodes.set(key, blob);
  while (resolvedTranscodes.size > MAX_CACHED_NORMALIZED_BLOBS) {
    const oldest = resolvedTranscodes.keys().next().value;
    if (oldest === undefined) break;
    resolvedTranscodes.delete(oldest);
  }
};

const requestServerTranscode = async (
  file: File,
  options: ImageTranscodeOptions,
): Promise<Blob> => {
  const key = await fileCacheKey(file, options);

  const cached = resolvedTranscodes.get(key);
  if (cached) return cached;

  const inFlight = inFlightTranscodes.get(key);
  if (inFlight) return inFlight;

  const request = (async () => {
    await acquireTranscodeSlot();
    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('maxWidth', String(options.maxWidth));
      formData.append('quality', String(options.quality));
      formData.append('maxBytes', String(options.maxBytes));
      formData.append('targetBytes', String(options.targetBytes));

      const response = await apiClient.post(
        '/uploads/preview-image',
        formData,
        {
          responseType: 'blob',
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: SERVER_IMAGE_TRANSCODE_TIMEOUT_MS,
        },
      );

      const blob =
        response.data instanceof Blob
          ? response.data
          : new Blob([response.data], { type: 'image/jpeg' });
      await assertServerJpegBlob(blob);
      rememberResolvedBlob(key, blob);
      return blob;
    } finally {
      releaseTranscodeSlot();
    }
  })();

  inFlightTranscodes.set(key, request);
  try {
    return await request;
  } finally {
    inFlightTranscodes.delete(key);
  }
};

const assertServerJpegBlob = async (blob: Blob): Promise<void> => {
  if (blob.size < 3) {
    throw new Error('Server preview returned an empty image');
  }

  const head = new Uint8Array(await readBlobBytes(blob.slice(0, 3)));
  const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  if (!isJpeg) {
    throw new Error('Server preview did not return JPEG bytes');
  }
};

const toNormalizedFile = (file: File, blob: Blob): File => {
  const baseName = file.name.replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}.pre.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });
};

export const getNormalizedImageFile = async (
  file: File,
  options: Partial<ImageTranscodeOptions> = {},
): Promise<File> => {
  const normalizedOptions: ImageTranscodeOptions = {
    ...CANONICAL_TRANSCODE_OPTIONS,
    ...options,
  };
  const blob = await requestServerTranscode(file, normalizedOptions);
  return toNormalizedFile(file, blob);
};

export const prepareImageForUpload = async (
  file: File,
  policy: UploadPolicy,
): Promise<File> => {
  if (/image\/gif/i.test(file.type) || /\.gif$/i.test(file.name)) return file;
  try {
    const processed = await preprocessImageFile(file, {
      maxSizeBytes: policy.maxSizeBytes,
      preferredSizeBytes: policy.preferredSizeBytes,
    });
    if (processed.file.size <= policy.maxSizeBytes) return processed.file;
  } catch {
    // A browser that cannot decode this file (HEIC) is recovered by the server pass.
  }
  try {
    const transcoded = await getNormalizedImageFile(file);
    if (transcoded.size <= policy.maxSizeBytes) return transcoded;
  } catch {
    /* Server normalize unavailable — the caller's check reports the file. */
  }
  return file;
};

export const uploadPreviewImage = async (file: File): Promise<string> => {
  const blob = await requestServerTranscode(file, CANONICAL_TRANSCODE_OPTIONS);
  return URL.createObjectURL(blob);
};
