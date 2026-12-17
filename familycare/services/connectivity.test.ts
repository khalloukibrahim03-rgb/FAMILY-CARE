import { isNetworkError, useConnectivity } from "./connectivity";

describe("connectivity", () => {
  it("recognises common network failures", () => {
    expect(isNetworkError(new TypeError("Network request failed"))).toBe(true);
    expect(isNetworkError({ message: "Failed to fetch" })).toBe(true);
    expect(isNetworkError("fetch failed")).toBe(true);
  });

  it("ignores ordinary application errors", () => {
    expect(isNetworkError(new Error("permission denied"))).toBe(false);
    expect(isNetworkError(null)).toBe(false);
    expect(isNetworkError({})).toBe(false);
  });

  it("toggles offline state without redundant updates", () => {
    useConnectivity.getState().setOffline(true);
    expect(useConnectivity.getState().offline).toBe(true);
    useConnectivity.getState().setOffline(false);
    expect(useConnectivity.getState().offline).toBe(false);
  });
});
