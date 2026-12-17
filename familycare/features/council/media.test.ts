import {
  councilMediaExtension,
  getCouncilMediaMaxBytes,
  MAX_COUNCIL_AUDIO_BYTES,
  MAX_COUNCIL_IMAGE_BYTES,
  MAX_COUNCIL_MEDIA_DURATION_SECONDS,
  MAX_COUNCIL_MEDIA_ITEMS,
  MAX_COUNCIL_VIDEO_BYTES,
  resolveCouncilMediaMimeType,
} from "./media";

describe("Family Council media validation", () => {
  it("accepts supported image, video and audio formats", () => {
    expect(resolveCouncilMediaMimeType("image", "image/jpeg", "a.jpg")).toBe("image/jpeg");
    expect(resolveCouncilMediaMimeType("image", "image/heic", "a.heic")).toBe("image/heic");
    expect(resolveCouncilMediaMimeType("video", "video/mp4", "a.mp4")).toBe("video/mp4");
    expect(resolveCouncilMediaMimeType("video", "video/quicktime", "a.mov")).toBe("video/quicktime");
    expect(resolveCouncilMediaMimeType("audio", "audio/m4a", "a.m4a")).toBe("audio/m4a");
    expect(resolveCouncilMediaMimeType("audio", "audio/webm", "a.webm")).toBe("audio/webm");
  });

  it("infers formats from extensions when picker MIME data is missing", () => {
    expect(resolveCouncilMediaMimeType("video", null, "clip.MOV")).toBe("video/quicktime");
    expect(resolveCouncilMediaMimeType("audio", undefined, "voice.webm")).toBe("audio/webm");
  });

  it("rejects unsupported MIME types and cross-kind mismatches", () => {
    expect(resolveCouncilMediaMimeType("image", "image/gif", "a.gif")).toBeNull();
    expect(resolveCouncilMediaMimeType("video", "image/jpeg", "a.jpg")).toBeNull();
    expect(resolveCouncilMediaMimeType("audio", "video/mp4", "a.mp4")).toBeNull();
  });

  it("keeps client limits aligned with the Storage policy", () => {
    expect(getCouncilMediaMaxBytes("image")).toBe(10 * 1024 * 1024);
    expect(getCouncilMediaMaxBytes("video")).toBe(50 * 1024 * 1024);
    expect(getCouncilMediaMaxBytes("audio")).toBe(15 * 1024 * 1024);
    expect(MAX_COUNCIL_IMAGE_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_COUNCIL_VIDEO_BYTES).toBe(50 * 1024 * 1024);
    expect(MAX_COUNCIL_AUDIO_BYTES).toBe(15 * 1024 * 1024);
    expect(MAX_COUNCIL_MEDIA_DURATION_SECONDS).toBe(120);
    expect(MAX_COUNCIL_MEDIA_ITEMS).toBe(6);
    expect(councilMediaExtension("audio/webm")).toBe("webm");
  });
});
