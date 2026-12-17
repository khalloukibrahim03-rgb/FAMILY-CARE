// Family Council hooks (server state via TanStack Query).
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks";
import {
  fetchComments,
  fetchFeed,
  signedMediaUrls,
  type CommentRow,
  type FeedPost,
} from "./api";

const PAGE_SIZE = 20;

export function useFeed(familyId: string | undefined) {
  const { session } = useSession();
  const myUserId = session?.user.id ?? "";
  return useInfiniteQuery<FeedPost[]>({
    queryKey: ["councilFeed", familyId],
    queryFn: ({ pageParam }) =>
      fetchFeed(familyId as string, PAGE_SIZE, pageParam as number, myUserId),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length === PAGE_SIZE ? allPages.length * PAGE_SIZE : undefined,
    enabled: !!familyId && !!session,
    staleTime: 15_000,
  });
}

// Signed URLs for private storage objects, cached ~55 minutes (1h expiry).
export function useSignedUrls(paths: string[]): Record<string, string> {
  const key = paths.join("|");
  const { data } = useQuery({
    queryKey: ["mediaUrls", key],
    queryFn: () => signedMediaUrls(paths),
    enabled: paths.length > 0,
    staleTime: 55 * 60_000,
  });
  return data ?? {};
}

export function useComments(postId: string | null): CommentRow[] {
  const { data } = useQuery<CommentRow[]>({
    queryKey: ["postComments", postId],
    queryFn: () => fetchComments(postId as string),
    enabled: !!postId,
    staleTime: 15_000,
  });
  return data ?? [];
}

export function useInvalidateCouncil(): () => void {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["councilFeed"] });
    void queryClient.invalidateQueries({ queryKey: ["postComments"] });
  };
}
