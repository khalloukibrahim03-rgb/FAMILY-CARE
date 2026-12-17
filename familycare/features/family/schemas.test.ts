import { FAMILY_TIMEZONES, familyNameSchema, joinSchema, inviteSchema, notificationPrefsSchema, normalizeMemberPermissions, memberPermissionsSchema } from "./schemas";

describe("familyNameSchema", () => {
  it("accepts a normal family name", () => {
    expect(familyNameSchema.safeParse("The Hartley Family").success).toBe(true);
  });

  it("rejects names shorter than 2 characters", () => {
    const result = familyNameSchema.safeParse("A");
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("family.error.nameLength");
    }
  });

  it("rejects names longer than 80 characters", () => {
    expect(familyNameSchema.safeParse("x".repeat(81)).success).toBe(false);
  });
});

describe("inviteSchema", () => {
  it("accepts a valid invitation", () => {
    expect(
      inviteSchema.safeParse({ email: "mom@example.com", role: "parent" }).success,
    ).toBe(true);
  });

  it("rejects unknown roles", () => {
    const result = inviteSchema.safeParse({ email: "mom@example.com", role: "owner" });
    expect(result.success).toBe(false);
  });
});

describe("joinSchema", () => {
  it("accepts a 64-hex-char token and lowercases it", () => {
    const token = "A".repeat(64);
    const result = joinSchema.safeParse({ token });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.token).toBe(token.toLowerCase());
    }
  });

  it("rejects short or non-hex tokens", () => {
    expect(joinSchema.safeParse({ token: "abc" }).success).toBe(false);
    expect(joinSchema.safeParse({ token: "z".repeat(64) }).success).toBe(false);
  });
});

describe("notificationPrefsSchema", () => {
  it("accepts valid prefs", () => {
    expect(
      notificationPrefsSchema.safeParse({
        push: true,
        email: false,
        quietHoursStart: "22:00",
        quietHoursEnd: "08:00",
      }).success,
    ).toBe(true);
  });

  it("preserves additional notification settings when validating preferences", () => {
    const result = notificationPrefsSchema.safeParse({
      push: true,
      email: false,
      quietHoursStart: "22:00",
      quietHoursEnd: "08:00",
      escalateAfterMinutes: 120,
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.escalateAfterMinutes).toBe(120);
  });

  it("rejects malformed quiet-hours times", () => {
    const result = notificationPrefsSchema.safeParse({
      push: true,
      email: false,
      quietHoursStart: "25:00",
      quietHoursEnd: "08:00",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("family.error.timeFormat");
    }
  });
});

describe("FAMILY_TIMEZONES", () => {
  it("covers US zones first with UTC last", () => {
    expect(FAMILY_TIMEZONES[0]).toBe("America/New_York");
    expect(FAMILY_TIMEZONES[FAMILY_TIMEZONES.length - 1]).toBe("UTC");
  });
});

describe("memberPermissionsSchema", () => {
  const valid = {
    viewCheckins: true,
    viewRequests: false,
  };

  it("accepts only a complete set of boolean permissions", () => {
    expect(memberPermissionsSchema.safeParse(valid).success).toBe(true);
    expect(memberPermissionsSchema.safeParse({ ...valid, viewRequests: "true" }).success).toBe(false);
    expect(memberPermissionsSchema.safeParse({ ...valid, viewCheckins: undefined }).success).toBe(false);
  });
});

describe("normalizeMemberPermissions", () => {
  const denied = {
    viewCheckins: false,
    viewRequests: false,
  };

  it("denies every permission for null, undefined and non-object input", () => {
    expect(normalizeMemberPermissions(null)).toEqual(denied);
    expect(normalizeMemberPermissions(undefined)).toEqual(denied);
    expect(normalizeMemberPermissions("admin")).toEqual(denied);
  });

  it("preserves only literal true values and denies missing or malformed flags", () => {
    expect(normalizeMemberPermissions({
      viewCheckins: true,
      viewRequests: 1,
      unexpectedPermission: true,
    })).toEqual({
      viewCheckins: true,
      viewRequests: false,
    });
  });
});

describe("invitation input normalization", () => {
  it("trims surrounding whitespace from an email address", () => {
    const result = inviteSchema.safeParse({ email: "  mom@example.com  ", role: "parent" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.email).toBe("mom@example.com");
  });

  it("rejects empty and malformed email addresses", () => {
    expect(inviteSchema.safeParse({ email: " ", role: "member" }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: "not-an-email", role: "member" }).success).toBe(false);
  });

  it("trims and lowercases invitation tokens before validation", () => {
    const token = "A".repeat(64);
    const result = joinSchema.safeParse({ token: `  ${token}  ` });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.token).toBe(token.toLowerCase());
  });
});
