import { signInSchema, signUpSchema } from "./schemas";

describe("signUpSchema", () => {
  const valid = {
    fullName: "Amal Family",
    email: "amal@example.com",
    password: "Safe-password-1",
    confirmPassword: "Safe-password-1",
  };

  it("accepts valid input", () => {
    expect(signUpSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects passwords shorter than 12 characters", () => {
    const bad = { ...valid, password: "short", confirmPassword: "short" };
    const result = signUpSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message === "auth.error.passwordLength")).toBe(true);
    }
  });

  it("rejects passwords without mixed case and a number", () => {
    const bad = { ...valid, password: "lowercaseonly", confirmPassword: "lowercaseonly" };
    const result = signUpSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message === "auth.error.passwordStrength")).toBe(true);
    }
  });

  it("rejects mismatched confirmation", () => {
    const bad = { ...valid, confirmPassword: "different-password" };
    const result = signUpSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message === "auth.error.passwordMatch")).toBe(true);
    }
  });

  it("rejects invalid emails", () => {
    const bad = { ...valid, email: "not-an-email" };
    const result = signUpSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((i) => i.message === "auth.error.invalidEmail")).toBe(true);
    }
  });
});

describe("signInSchema", () => {
  it("accepts a valid credential shape", () => {
    expect(
      signInSchema.safeParse({ email: "a@b.co", password: "x" }).success,
    ).toBe(true);
  });

  it("requires a non-empty password", () => {
    const result = signInSchema.safeParse({ email: "a@b.co", password: "" });
    expect(result.success).toBe(false);
  });
});
