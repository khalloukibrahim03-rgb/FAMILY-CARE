import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks";
import { fetchNotifications } from "./api";

export function useNotifications() {
  const { session } = useSession();
  return useQuery({
    queryKey: ["notifications", session?.user.id],
    queryFn: () => fetchNotifications(session!.user.id),
    enabled: !!session,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

export function useInvalidateNotifications() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };
}
