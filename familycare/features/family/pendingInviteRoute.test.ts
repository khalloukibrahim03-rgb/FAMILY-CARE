import {
  getPostAuthDestination,
  getRecoveryDestination,
} from "./pendingInviteRoute";

describe("pending invitation authentication routing", () => {
  it("returns to invitation acceptance after sign-in when an invite is pending", () => {
    expect(getPostAuthDestination(true)).toBe("/onboarding/decide");
  });

  it("uses the normal app destination when there is no pending invite", () => {
    expect(getPostAuthDestination(false)).toBe("/");
  });

  it("continues an email auth callback into the pending invitation flow", () => {
    expect(getRecoveryDestination("auth/callback", true)).toBe("/onboarding/decide");
  });

  it("keeps password recovery on its dedicated screen", () => {
    expect(getRecoveryDestination("reset-password", true)).toBe("/reset-password");
  });
});
