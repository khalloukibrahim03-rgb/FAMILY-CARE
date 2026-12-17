jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

import * as SecureStore from "expo-secure-store";

import { hydratePendingInvite, usePendingInvite } from "./pendingInvite";

const secureStore = SecureStore as jest.Mocked<typeof SecureStore>;

describe("pendingInvite store", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    secureStore.getItemAsync.mockResolvedValue(null);
    secureStore.setItemAsync.mockResolvedValue(undefined);
    secureStore.deleteItemAsync.mockResolvedValue(undefined);
    usePendingInvite.setState({
      token: null,
      onboardingActive: false,
      hydrated: false,
      hydrating: false,
      tokenSet: false,
    });
  });

  afterEach(async () => {
    await usePendingInvite.getState().setToken(null);
  });

  it("starts empty", () => {
    expect(usePendingInvite.getState().token).toBeNull();
  });

  it("stores and securely persists a token captured from a deep link", async () => {
    const token = "a".repeat(64);
    await usePendingInvite.getState().setToken(token);

    expect(usePendingInvite.getState().token).toBe(token);
    expect(secureStore.setItemAsync).toHaveBeenCalledWith(
      "familycare.pending-invite.v1",
      token,
    );
  });

  it("clears the token from memory and secure storage after acceptance", async () => {
    await usePendingInvite.getState().setToken("b".repeat(64));
    await usePendingInvite.getState().setToken(null);

    expect(usePendingInvite.getState().token).toBeNull();
    expect(secureStore.deleteItemAsync).toHaveBeenCalledWith(
      "familycare.pending-invite.v1",
    );
  });

  it("restores a pending token after an app restart", async () => {
    secureStore.getItemAsync.mockResolvedValue("c".repeat(64));

    await hydratePendingInvite();

    expect(usePendingInvite.getState().token).toBe("c".repeat(64));
    expect(usePendingInvite.getState().hydrated).toBe(true);
  });

  it("does not overwrite a fresh deep link with a stale in-flight read", async () => {
    let resolveRead!: (value: string | null) => void;
    secureStore.getItemAsync.mockReturnValue(
      new Promise<string | null>((resolve) => {
        resolveRead = resolve;
      }),
    );

    const hydration = hydratePendingInvite();
    await Promise.resolve();
    await usePendingInvite.getState().setToken("d".repeat(64));
    resolveRead("stale-token");
    await hydration;

    expect(usePendingInvite.getState().token).toBe("d".repeat(64));
  });
});
