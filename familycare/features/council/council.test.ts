// Council validation schemas + error mapping.
import { mapCouncilError } from "./errors";
import { commentSchema, postContentSchema, REACTIONS, reactionKindSchema } from "./schemas";

describe("postContentSchema", () => {
  it("accepts empty (media-only posts) and rejects over 4000 chars", () => {
    expect(postContentSchema.safeParse("").success).toBe(true);
    expect(postContentSchema.safeParse("x".repeat(4001)).success).toBe(false);
    const result = postContentSchema.safeParse("x".repeat(4001));
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("council.error.contentTooLong");
    }
  });
});

describe("commentSchema", () => {
  it("trims and accepts a normal comment", () => {
    const result = commentSchema.safeParse("  Hi mom!  ");
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toBe("Hi mom!");
  });

  it("rejects whitespace-only comments", () => {
    expect(commentSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects comments over 1000 chars with the mapped key", () => {
    const result = commentSchema.safeParse("x".repeat(1001));
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("council.error.commentTooLong");
    }
  });
});

describe("reactionKindSchema", () => {
  it("accepts exactly the three supported reactions", () => {
    for (const r of REACTIONS) {
      expect(reactionKindSchema.safeParse(r).success).toBe(true);
    }
    expect(reactionKindSchema.safeParse("shrug").success).toBe(false);
  });
});

describe("mapCouncilError", () => {
  it("maps content/comment length violations", () => {
    expect(mapCouncilError({ message: 'violates check constraint "family_posts_content_check"' })).toBe(
      "council.error.contentTooLong",
    );
    expect(mapCouncilError({ message: 'violates check constraint "post_comments_content_check"' })).toBe(
      "council.error.commentTooLong",
    );
  });

  it("maps media rejections (mime/size)", () => {
    expect(mapCouncilError({ message: "mime type not allowed" })).toBe("council.error.media");
    expect(mapCouncilError({ message: "Payload too large" })).toBe("council.error.media");
  });

  it("falls back to a generic error", () => {
    expect(mapCouncilError({ message: "weird failure" })).toBe("common.error");
  });
});
