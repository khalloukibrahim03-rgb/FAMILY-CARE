jest.mock("@/services/supabase/client", () => ({
  supabase: {
    from: jest.fn(),
  },
}));

import { supabase } from "@/services/supabase/client";
import { markNotificationRead } from "./api";

const client = supabase as unknown as { from: jest.Mock };

describe("markNotificationRead", () => {
  let query: {
    update: jest.Mock;
    eq: jest.Mock;
    is: jest.Mock;
    select: jest.Mock;
    maybeSingle: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    query = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: { id: "notification-id" }, error: null }),
    };
    client.from.mockReturnValue(query);
  });

  it("reports an RLS-filtered update instead of silently succeeding", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null });

    await expect(markNotificationRead("recipient-id", "notification-id"))
      .rejects.toThrow("not_allowed");

    expect(query.eq).toHaveBeenNthCalledWith(1, "id", "notification-id");
    expect(query.eq).toHaveBeenNthCalledWith(2, "recipient_id", "recipient-id");
    expect(query.is).toHaveBeenCalledWith("read_at", null);
    expect(query.select).toHaveBeenCalledWith("id");
  });

  it("resolves when the recipient's unread notification is updated", async () => {
    await expect(markNotificationRead("recipient-id", "notification-id"))
      .resolves.toBeUndefined();
  });

  it("propagates database errors", async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: new Error("database unavailable") });

    await expect(markNotificationRead("recipient-id", "notification-id"))
      .rejects.toThrow("database unavailable");
  });
});
