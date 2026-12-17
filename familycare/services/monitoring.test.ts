import { clearReports, recentReports, reportError, scrub, setErrorSink } from "./monitoring";

describe("monitoring", () => {
  beforeEach(() => {
    clearReports();
    setErrorSink(null);
  });

  it("removes emails, ids and long tokens from messages", () => {
    const text = scrub(
      "failed for jane@example.com id 123e4567-e89b-12d3-a456-426614174000 token abcdefghijklmnopqrstuvwxyz0123456789",
    );
    expect(text).not.toContain("jane@example.com");
    expect(text).not.toContain("123e4567");
    expect(text).toContain("[email]");
    expect(text).toContain("[id]");
    expect(text).toContain("[token]");
  });

  it("sends scrubbed reports to the registered sink and keeps a bounded buffer", () => {
    const sink = jest.fn();
    setErrorSink(sink);
    reportError(new Error("boom for a@b.co"), { screen: "dashboard" });
    expect(sink).toHaveBeenCalledTimes(1);
    expect(sink.mock.calls[0][0].error.message).toBe("boom for [email]");
    for (let i = 0; i < 30; i += 1) reportError(`e${i}`);
    expect(recentReports()).toHaveLength(20);
  });

  it("never throws when the sink fails", () => {
    setErrorSink(() => {
      throw new Error("sink down");
    });
    expect(() => reportError("x")).not.toThrow();
  });
});
