import * as SecureStore from "expo-secure-store";

import { LargeSecureStore } from "./storage";

jest.mock("expo-secure-store", () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    getItemAsync: jest.fn((key: string) =>
      Promise.resolve(store.get(key) ?? null),
    ),
    setItemAsync: jest.fn((key: string, value: string) => {
      store.set(key, value);
      return Promise.resolve();
    }),
    deleteItemAsync: jest.fn((key: string) => {
      store.delete(key);
      return Promise.resolve();
    }),
  };
});

const mocked = SecureStore as unknown as {
  __store: Map<string, string>;
};

describe("LargeSecureStore", () => {
  const store = new LargeSecureStore();

  beforeEach(() => {
    mocked.__store.clear();
  });

  it("stores small values without chunking", async () => {
    await store.setItem("k1", "hello");
    expect(mocked.__store.get("k1")).toBe("hello");
    await expect(store.getItem("k1")).resolves.toBe("hello");
  });

  it("chunks large values transparently", async () => {
    const value = "x".repeat(5000);
    await store.setItem("k2", value);
    expect(mocked.__store.get("k2")).toMatch(/^__FCOS_CHUNKS__:/);
    await expect(store.getItem("k2")).resolves.toBe(value);
  });

  it("replaces a large value atomically and removes the previous generation", async () => {
    const first = "a".repeat(5000);
    const second = "b".repeat(7000);
    await store.setItem("session", first);
    const firstManifest = mocked.__store.get("session");
    await store.setItem("session", second);
    const secondManifest = mocked.__store.get("session");

    expect(secondManifest).not.toBe(firstManifest);
    await expect(store.getItem("session")).resolves.toBe(second);
    expect([...mocked.__store.keys()].some((key) => key.startsWith("session.") && key.includes(firstManifest!.slice("__FCOS_CHUNKS__:".length).split(":")[0]))).toBe(false);
  });

  it("cleans old chunks when a large value is replaced by a small value", async () => {
    await store.setItem("session", "y".repeat(5000));
    await store.setItem("session", "short session");
    expect(mocked.__store.get("session")).toBe("short session");
    expect([...mocked.__store.keys()].filter((key) => key.startsWith("session."))).toHaveLength(0);
    await expect(store.getItem("session")).resolves.toBe("short session");
  });

  it("reads legacy chunk manifests written by the previous adapter", async () => {
    mocked.__store.set("legacy", "__FCOS_CHUNKS__:2");
    mocked.__store.set("legacy.0", "old ");
    mocked.__store.set("legacy.1", "session");
    await expect(store.getItem("legacy")).resolves.toBe("old session");
  });

  it("removes every chunk on removeItem", async () => {
    await store.setItem("k3", "y".repeat(5000));
    await store.removeItem("k3");
    expect(mocked.__store.has("k3")).toBe(false);
    expect([...mocked.__store.keys()].filter((key) => key.startsWith("k3."))).toHaveLength(0);
    await expect(store.getItem("k3")).resolves.toBeNull();
  });

  it("returns null for missing keys", async () => {
    await expect(store.getItem("missing")).resolves.toBeNull();
  });
});
