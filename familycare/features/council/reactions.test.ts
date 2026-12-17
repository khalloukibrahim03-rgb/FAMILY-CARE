// Council pure helpers: reaction aggregation, storage path building.
import { computeReactions, emptyReactionCounts, mediaObjectPath, mimeToExt } from "./reactions";

describe("computeReactions", () => {
  const me = "user-1";

  it("counts reactions per kind and splits out my own", () => {
    const result = computeReactions(
      [
        { reaction: "like", user_id: me },
        { reaction: "like", user_id: "u2" },
        { reaction: "love", user_id: "u2" },
        { reaction: "love", user_id: "u3" },
        { reaction: "celebrate", user_id: me },
      ],
      me,
    );
    expect(result.reactions).toEqual({ like: 2, love: 2, celebrate: 1 });
    expect(result.myReactions.sort()).toEqual(["celebrate", "like"]);
  });

  it("returns zeros and no own reactions for an empty set", () => {
    const result = computeReactions([], me);
    expect(result.reactions).toEqual(emptyReactionCounts());
    expect(result.myReactions).toEqual([]);
  });

  it("ignores unknown reaction kinds from older clients", () => {
    const result = computeReactions(
      [{ reaction: "shrug", user_id: me }] as { reaction: string; user_id: string }[],
      me,
    );
    expect(result.reactions).toEqual(emptyReactionCounts());
    expect(result.myReactions).toEqual([]);
  });
});

describe("mimeToExt", () => {
  it("maps allowlisted mimes", () => {
    expect(mimeToExt("image/jpeg")).toBe("jpg");
    expect(mimeToExt("audio/m4a")).toBe("m4a");
    expect(mimeToExt("video/quicktime")).toBe("mov");
  });

  it("falls back to the file extension", () => {
    expect(mimeToExt("application/octet-stream", "clip.WEBM")).toBe("webm");
  });

  it("falls back to bin for unknown mimes without names", () => {
    expect(mimeToExt("application/octet-stream")).toBe("bin");
  });
});

describe("mediaObjectPath", () => {
  it("keeps the family_id as the first path segment (0013 RLS convention)", () => {
    const path = mediaObjectPath("fam-1", "post-2", "jpg");
    expect(path.startsWith("fam-1/post-2/")).toBe(true);
    expect(path.endsWith(".jpg")).toBe(true);
  });
});
