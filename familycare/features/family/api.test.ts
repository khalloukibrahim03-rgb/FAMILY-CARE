jest.mock("@/services/supabase/client", () => ({
  supabase: { rpc: jest.fn(), from: jest.fn() },
}));

import { supabase } from "@/services/supabase/client";
import {
  acceptInvitation,
  createInvitation,
  fetchInvitations,
  fetchMyFamilies,
  fetchNotificationPrefs,
  updateMemberPermissions,
  upsertNotificationPrefs,
} from "./api";

const rpcMock = supabase.rpc as jest.Mock;
const fromMock = supabase.from as jest.Mock;

function queryMock(result: unknown) {
  const query: Record<string, jest.Mock | ((resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>)> = {};
  for (const method of ["select", "order", "eq", "update", "upsert"]) {
    query[method] = jest.fn(() => query);
  }
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  query.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return query;
}

describe("family API workflows", () => {
  beforeEach(() => jest.clearAllMocks());

  it("maps the signed-in user's family membership and normalizes permissions", async () => {
    const query = queryMock({
      data: [{
        user_id: "user-1",
        role: "member",
        display_name: "Alex",
        permissions: { viewCheckins: true },
        joined_at: "2026-12-01T00:00:00.000Z",
        family: {
          id: "family-1",
          name: "Home",
          timezone: "Europe/London",
          checkin_expected_at: "09:00",
          checkin_grace_minutes: 30,
        },
      }],
      error: null,
    });
    fromMock.mockReturnValue(query);

    const families = await fetchMyFamilies("user-1");

    expect(families).toHaveLength(1);
    expect(families[0]?.family.id).toBe("family-1");
    expect(families[0]?.permissions).toEqual({
      viewCheckins: true,
      viewRequests: false,
    });
    expect(query.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(query.order).toHaveBeenCalledWith("joined_at", { ascending: true });
  });

  it("creates and accepts invitations through their scoped RPCs", async () => {
    rpcMock
      .mockResolvedValueOnce({ data: "raw-invite-token", error: null })
      .mockResolvedValueOnce({ data: "family-joined", error: null });

    await expect(createInvitation({
      familyId: "family-1",
      email: "member@example.com",
      role: "member",
    })).resolves.toBe("raw-invite-token");
    await expect(acceptInvitation("a".repeat(64))).resolves.toBe("family-joined");

    expect(rpcMock).toHaveBeenNthCalledWith(1, "create_invitation", {
      p_family_id: "family-1",
      p_email: "member@example.com",
      p_role: "member",
    });
    expect(rpcMock).toHaveBeenNthCalledWith(2, "accept_invitation", {
      p_token: "a".repeat(64),
    });
  });

  it("returns only pending invitations and validates returned roles", async () => {
    const query = queryMock({
      data: [{
        id: "invite-1",
        email: "member@example.com",
        role: "member",
        status: "pending",
        expires_at: "2026-12-20T00:00:00.000Z",
        created_at: "2026-12-10T00:00:00.000Z",
      }],
      error: null,
    });
    fromMock.mockReturnValue(query);

    await expect(fetchInvitations("family-1")).resolves.toEqual([{
      id: "invite-1",
      email: "member@example.com",
      role: "member",
      status: "pending",
      expires_at: "2026-12-20T00:00:00.000Z",
      created_at: "2026-12-10T00:00:00.000Z",
    }]);
    expect(query.eq).toHaveBeenNthCalledWith(1, "family_id", "family-1");
    expect(query.eq).toHaveBeenNthCalledWith(2, "status", "pending");
  });

  it("uses safe notification defaults when stored preferences are malformed", async () => {
    const query = queryMock({ data: { prefs: { push: "yes" } }, error: null });
    fromMock.mockReturnValue(query);

    await expect(fetchNotificationPrefs({ familyId: "family-1", userId: "user-1" })).resolves.toEqual({
      push: true,
      email: false,
      quietHoursStart: "22:00",
      quietHoursEnd: "08:00",
    });
  });

  it("does not report a member-permission update when RLS returns no row", async () => {
    const query = queryMock({ data: null, error: null });
    fromMock.mockReturnValue(query);

    await expect(updateMemberPermissions({
      familyId: "family-1",
      userId: "member-1",
      permissions: {
        viewCheckins: true,
        viewRequests: false,
      },
    })).rejects.toThrow("not_allowed");
  });

  it("upserts notification preferences with their family and user scope", async () => {
    const query = queryMock({ error: null });
    fromMock.mockReturnValue(query);
    const prefs = { push: true, email: false, quietHoursStart: "22:00", quietHoursEnd: "08:00" };

    await expect(upsertNotificationPrefs({ familyId: "family-1", userId: "user-1", prefs })).resolves.toBeUndefined();
    expect(query.upsert).toHaveBeenCalledWith({
      family_id: "family-1",
      user_id: "user-1",
      prefs,
    });
  });
});
