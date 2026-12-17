// Care hooks (server state via TanStack Query). Permission-gated callers
// pass `undefined` to disable a query (RLS would also hide the rows).
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks";
import {
  fetchFamilyCheckinsToday,
  fetchOpenRequests,
  fetchTodayCheckin,
  type CareRequest,
  type CheckinSummary,
  type TodayCheckin,
} from "./api";

export function useTodayCheckin(
  familyId: string | undefined,
  userId: string | undefined,
): {
  checkin: TodayCheckin;
  isPending: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
} {
  const query = useQuery<TodayCheckin>({
    queryKey: ["myCheckin", familyId, userId],
    queryFn: () => fetchTodayCheckin(familyId as string, userId as string),
    enabled: !!familyId && !!userId,
    staleTime: 60_000,
  });
  return {
    checkin: query.data ?? null,
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useFamilyCheckinsToday(
  familyId: string | undefined,
): {
  checkins: CheckinSummary[];
  isPending: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
} {
  const { session } = useSession();
  const query = useQuery<CheckinSummary[]>({
    queryKey: ["familyCheckins", familyId],
    queryFn: () => fetchFamilyCheckinsToday(familyId as string),
    enabled: !!familyId && !!session,
    staleTime: 60_000,
  });
  return {
    checkins: query.data ?? [],
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useOpenRequests(familyId: string | undefined): {
  requests: CareRequest[];
  isPending: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
} {
  const { session } = useSession();
  const query = useQuery<CareRequest[]>({
    queryKey: ["careRequests", familyId],
    queryFn: () => fetchOpenRequests(familyId as string, session?.user.id ?? ""),
    enabled: !!familyId && !!session,
    staleTime: 30_000,
  });
  return {
    requests: query.data ?? [],
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
}

export function useInvalidateCare(): () => void {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["myCheckin"] });
    void queryClient.invalidateQueries({ queryKey: ["familyCheckins"] });
    void queryClient.invalidateQueries({ queryKey: ["careRequests"] });
  };
}
