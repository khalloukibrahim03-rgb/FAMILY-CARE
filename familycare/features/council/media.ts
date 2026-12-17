export type CouncilMediaType = "image" | "video" | "audio";

export const MAX_COUNCIL_MEDIA_ITEMS = 6;
export const MAX_COUNCIL_MEDIA_DURATION_SECONDS = 120;
export const MAX_COUNCIL_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_COUNCIL_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_COUNCIL_AUDIO_BYTES = 15 * 1024 * 1024;

const SUPPORTED: Record<CouncilMediaType, Record<string, string>> = {
  image: {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
  },
  video: {
    "video/mp4": "mp4",
    "video/quicktime": "mov",
  },
  audio: {
    "audio/m4a": "m4a",
    "audio/webm": "webm",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
  },
};

export function resolveCouncilMediaMimeType(
  mediaType: CouncilMediaType,
  mimeType: string | null | undefined,
  fileName: string | null | undefined,
): string | null {
  const supported = SUPPORTED[mediaType];
  const supplied = mimeType?.trim().toLowerCase();
  if (supplied) return Object.prototype.hasOwnProperty.call(supported, supplied) ? supplied : null;
  const extension = fileName?.split(".").pop()?.toLowerCase();
  if (!extension) return null;
  return Object.entries(supported).find(([, ext]) => ext === extension)?.[0] ?? null;
}

export function councilMediaExtension(mimeType: string): string | null {
  const normalized = mimeType.trim().toLowerCase();
  for (const formats of Object.values(SUPPORTED)) {
    if (formats[normalized]) return formats[normalized];
  }
  return null;
}

export function getCouncilMediaMaxBytes(mediaType: CouncilMediaType): number {
  if (mediaType === "image") return MAX_COUNCIL_IMAGE_BYTES;
  if (mediaType === "video") return MAX_COUNCIL_VIDEO_BYTES;
  return MAX_COUNCIL_AUDIO_BYTES;
}
