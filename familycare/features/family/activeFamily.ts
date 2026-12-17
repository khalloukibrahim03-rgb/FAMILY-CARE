import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const STORAGE_KEY = "familycare.active-families.v1";
let persistenceQueue: Promise<void> = Promise.resolve();

type ActiveFamilyState = {
  selections: Record<string, string>;
  hydrated: boolean;
  hydrating: boolean;
  hydrate: () => Promise<void>;
  select: (userId: string, familyId: string | null) => Promise<void>;
};

function parseSelections(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      ([userId, familyId]) =>
        userId.length > 0 && typeof familyId === "string" && familyId.length > 0,
    ),
  );
}

export const useActiveFamily = create<ActiveFamilyState>((set, get) => ({
  selections: {},
  hydrated: false,
  hydrating: false,

  hydrate: async () => {
    if (get().hydrated || get().hydrating) return;
    set({ hydrating: true });
    try {
      const raw = await SecureStore.getItemAsync(STORAGE_KEY);
      if (raw) {
        set({ selections: parseSelections(JSON.parse(raw)) });
      }
    } catch {
      // A corrupt or unavailable preference must never block family access.
      set({ selections: {} });
    } finally {
      set({ hydrated: true, hydrating: false });
    }
  },

  select: async (userId, familyId) => {
    const selections = { ...get().selections };
    if (familyId) {
      selections[userId] = familyId;
    } else {
      delete selections[userId];
    }
    set({ selections });
    persistenceQueue = persistenceQueue.then(async () => {
      if (Object.keys(selections).length > 0) {
        await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(selections));
      } else {
        await SecureStore.deleteItemAsync(STORAGE_KEY);
      }
    }).catch(() => {
      // The in-memory selection remains usable for this app session.
    });
    await persistenceQueue;
  },
}));
