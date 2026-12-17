import type { MyFamily } from "./api";
import { resolveActiveFamily } from "./selection";

const family = (id: string, name: string): MyFamily => ({
  role: "member",
  userId: "user-1",
  displayName: "Member",
  permissions: {
    viewCheckins: true,
    viewRequests: true,
  },
  family: {
    id,
    name,
    timezone: "UTC",
    checkin_expected_at: "09:00:00",
    checkin_grace_minutes: 120,
  },
});

describe("resolveActiveFamily", () => {
  const families = [family("family-a", "Family A"), family("family-b", "Family B")];

  it("returns the selected family when the id is valid", () => {
    expect(resolveActiveFamily(families, "family-b")?.family.name).toBe("Family B");
  });

  it("falls back to the first available family for a stale selection", () => {
    expect(resolveActiveFamily(families, "deleted-family")?.family.name).toBe("Family A");
  });

  it("returns null when the user has no family memberships", () => {
    expect(resolveActiveFamily([], null)).toBeNull();
  });
});
