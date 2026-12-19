import { useQuery } from "convex/react";
import { useAppAuth } from "@/lib/auth/client";
import { useUserCreation } from "@/components/UserCreationProvider";
import { anyPublicApi } from "@/lib/convexAnyApi";

export function useUserData() {
  const { isLoaded: authLoaded, isSignedIn } = useAppAuth();
  const { isUserReady, userCreationLoading, currentUser } = useUserCreation();

  // Only fetch user stats when user is ready (signed in + user record exists + not creating)
  const userStats = useQuery(
    anyPublicApi.users.getUserStats,
    isUserReady && currentUser ? {} : "skip",
  );

  const isLoading =
    !authLoaded ||
    userCreationLoading ||
    (isSignedIn && !currentUser) ||
    (isUserReady && userStats === undefined);

  return {
    isLoading,
    isSignedIn,
    userStats,
    isPremium: false,
    subscriptionEnd: undefined,
    userCreationLoading,
    isUserReady,
  };
}
