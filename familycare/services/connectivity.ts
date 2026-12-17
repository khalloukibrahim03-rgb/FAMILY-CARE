// Lightweight offline detection without a native module: the app is treated as
// offline after a query fails with a network error and online again after any
// query succeeds. This drives a banner; it never blocks the UI.
import type { QueryClient } from "@tanstack/react-query";
import { create } from "zustand";

const NETWORK_ERROR = /network request failed|failed to fetch|fetch failed|network error|timed out|timeout|offline/i;

export function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  const message =
    typeof error === "string"
      ? error
      : typeof (error as { message?: unknown }).message === "string"
        ? (error as { message: string }).message
        : "";
  return NETWORK_ERROR.test(message);
}

type ConnectivityState = {
  offline: boolean;
  setOffline: (offline: boolean) => void;
};

export const useConnectivity = create<ConnectivityState>((set) => ({
  offline: false,
  setOffline: (offline) => set((state) => (state.offline === offline ? state : { offline })),
}));

let attached = false;

export function attachConnectivity(client: QueryClient): void {
  if (attached) return;
  attached = true;
  client.getQueryCache().subscribe((event) => {
    if (event.type !== "updated") return;
    if (event.action.type === "error" && isNetworkError(event.action.error)) {
      useConnectivity.getState().setOffline(true);
    } else if (event.action.type === "success") {
      useConnectivity.getState().setOffline(false);
    }
  });
}
