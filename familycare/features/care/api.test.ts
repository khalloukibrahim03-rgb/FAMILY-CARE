jest.mock("@/services/supabase/client", () => ({
  supabase: { from: jest.fn() },
}));

import { supabase } from "@/services/supabase/client";
import {
  createCareRequest,
  fetchOpenRequests,
  submitCheckin,
  updateCareRequest,
} from "./api";

const fromMock = supabase.from as jest.Mock;

function queryMock(result: unknown) {
  const query: Record<string, jest.Mock | ((resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise<unknown>)> = {};
  for (const method of ["select", "eq", "gte", "order", "in", "insert", "update"]) {
    query[method] = jest.fn(() => query);
  }
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  query.then = (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return query;
}

describe("care API workflows", () => {
  beforeEach(() => jest.clearAllMocks());

  it("treats a duplicate daily check-in as already completed", async () => {
    const query = queryMock({
      error: { code: "23505", message: "duplicate key value violates unique constraint" },
    });
    fromMock.mockReturnValue(query);

    await expect(submitCheckin({ familyId: "family-1", userId: "user-1", note: "I'm okay" }))
      .resolves.toBe("already");
    expect(query.insert).toHaveBeenCalledWith({
      family_id: "family-1",
      user_id: "user-1",
      source: "app",
      note: "I'm okay",
    });
  });

  it("creates care requests with the authenticated family context", async () => {
    const query = queryMock({ error: null });
    fromMock.mockReturnValue(query);

    await expect(createCareRequest({
      familyId: "family-1",
      userId: "user-1",
      requestType: "transportation",
      details: "Need a ride",
    })).resolves.toBeUndefined();
    expect(query.insert).toHaveBeenCalledWith({
      family_id: "family-1",
      requested_by: "user-1",
      request_type: "transportation",
      details: "Need a ride",
    });
  });

  it("maps open and claimed requests and identifies the requester", async () => {
    const query = queryMock({
      data: [{
        id: "request-1",
        request_type: "visit",
        details: "Please visit",
        status: "claimed",
        created_at: "2026-12-10T08:00:00.000Z",
        resolved_at: null,
        requested_by: "user-1",
        claimer: { full_name: "Sam" },
      }],
      error: null,
    });
    fromMock.mockReturnValue(query);

    await expect(fetchOpenRequests("family-1", "user-1")).resolves.toEqual([{
      id: "request-1",
      requestType: "visit",
      details: "Please visit",
      status: "claimed",
      createdAt: "2026-12-10T08:00:00.000Z",
      resolvedAt: null,
      isMine: true,
      claimerName: "Sam",
    }]);
    expect(query.eq).toHaveBeenCalledWith("family_id", "family-1");
    expect(query.in).toHaveBeenCalledWith("status", ["open", "claimed"]);
  });

  it("sets the claimer to the acting member and leaves resolution time to PostgreSQL", async () => {
    const query = queryMock({ data: { id: "request-1" }, error: null });
    fromMock.mockReturnValue(query);

    await expect(updateCareRequest("request-1", "claim", "user-2")).resolves.toBeUndefined();
    expect(query.update).toHaveBeenCalledWith({ status: "claimed", claimed_by: "user-2" });
  });

  it("does not send a client timestamp when resolving a request", async () => {
    const query = queryMock({ data: { id: "request-1" }, error: null });
    fromMock.mockReturnValue(query);

    await expect(updateCareRequest("request-1", "resolve", "user-2")).resolves.toBeUndefined();
    expect(query.update).toHaveBeenCalledWith({ status: "resolved" });
  });

  it("rejects a silent RLS no-op instead of reporting success", async () => {
    const query = queryMock({ data: null, error: null });
    fromMock.mockReturnValue(query);

    await expect(updateCareRequest("request-1", "cancel", "user-1")).rejects.toThrow("not_allowed");
  });
});
