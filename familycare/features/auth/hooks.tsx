// Session provider: single source of truth for auth state.
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/services/supabase/client";
import { signOut as apiSignOut } from "./api";
import { createSessionHydrationGuard } from "./sessionLifecycle";

type SessionState = {
  session: Session | null;
  // false until the stored session has been resolved (prevents redirect loops)
  initialized: boolean;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState>({
  session: null,
  initialized: false,
  signOut: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const guard = createSessionHydrationGuard(setSession, () => setInitialized(true));
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      // Never let one account's cached family data survive into the next
      // sign-in on the same device (sign-out, account deletion, expiry).
      if (event === "SIGNED_OUT") queryClient.clear();
      guard.handleAuthEvent(nextSession);
    });

    void supabase.auth.getSession()
      .then(({ data: sessionData, error }) => {
        if (error) throw error;
        guard.handleInitialSession(sessionData.session);
      })
      .catch(() => {
        // If secure storage cannot restore a session, remain signed out.
        guard.handleInitialSession(null);
      })
      .finally(() => guard.finishInitialization());

    return () => {
      guard.dispose();
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<SessionState>(
    () => ({ session, initialized, signOut: apiSignOut }),
    [session, initialized],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}
