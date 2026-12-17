import type { Session } from "@supabase/supabase-js";

export function createSessionHydrationGuard(
  onSession: (session: Session | null) => void,
  onInitialized: () => void,
) {
  let authEventReceived = false;
  let active = true;

  return {
    handleAuthEvent(session: Session | null) {
      if (!active) return;
      authEventReceived = true;
      onSession(session);
    },
    handleInitialSession(session: Session | null) {
      if (!active || authEventReceived) return;
      onSession(session);
    },
    finishInitialization() {
      if (active) onInitialized();
    },
    dispose() {
      active = false;
    },
  };
}
