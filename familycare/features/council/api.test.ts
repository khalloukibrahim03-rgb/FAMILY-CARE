jest.mock("@/services/supabase/client", () => ({
  supabase: {
    from: jest.fn(),
    storage: {
      from: jest.fn(),
    },
  },
}));

import { supabase } from "@/services/supabase/client";
import { deletePost } from "./api";

const client = supabase as unknown as {
  from: jest.Mock;
  storage: { from: jest.Mock };
};

describe("deletePost", () => {
  const path = "family-id/post-id/photo.jpg";
  let mediaQuery: {
    select: jest.Mock;
    eq: jest.Mock;
  };
  let postQuery: {
    delete: jest.Mock;
    eq: jest.Mock;
    select: jest.Mock;
    maybeSingle: jest.Mock;
  };
  let remove: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mediaQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockResolvedValue({ data: [{ storage_path: path }], error: null }),
    };
    postQuery = {
      delete: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    remove = jest.fn().mockResolvedValue({ error: null });
    client.from.mockImplementation((table: string) =>
      table === "post_media" ? mediaQuery : postQuery,
    );
    client.storage.from.mockReturnValue({ remove });
  });

  it("reports an RLS-filtered parent deletion instead of silently succeeding", async () => {
    await expect(deletePost("post-id")).rejects.toThrow("not_allowed");

    expect(remove).toHaveBeenCalledWith([path]);
    expect(postQuery.select).toHaveBeenCalledWith("id");
    expect(postQuery.maybeSingle).toHaveBeenCalled();
  });

  it("completes when the parent post row is actually deleted", async () => {
    postQuery.maybeSingle.mockResolvedValue({ data: { id: "post-id" }, error: null });

    await expect(deletePost("post-id")).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledWith([path]);
  });
});
