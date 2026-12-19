"use client";

import { useEffect, useMemo, useRef } from "react";
import { useAppAuth } from "@/lib/auth/client";
import { useUserCreation } from "@/components/UserCreationProvider";
import { logger } from "@/lib/logger";
import { hashIdentifier } from "@/observability/hash";
import { captureClientException } from "@/observability/reporter";

interface UseAuthStateReturn {
  userId: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

type AuthPhase =
  "loading" | "signed-out" | "missing-subject" | "awaiting-convex-user" | "authenticated";

/**
 * Provides stable authentication state with the Convex database `users._id`.
 *
 * Bridges Better Auth (`useAppAuth`) and `UserCreationProvider` so gameplay and
 * progress hooks always receive the canonical Convex user ID (never an external
 * subject ID).
 */
export function useAuthState(): UseAuthStateReturn {
  const { user, isLoaded, isSignedIn } = useAppAuth();
  const { currentUser, userCreationLoading } = useUserCreation();
  const prevStateRef = useRef<UseAuthStateReturn | null>(null);
  const prevPhaseRef = useRef<AuthPhase | null>(null);

  const authPhase = useMemo<AuthPhase>(() => {
    if (!isLoaded || userCreationLoading) {
      return "loading";
    }
    if (!isSignedIn || !user) {
      return "signed-out";
    }
    if (!user.id) {
      return "missing-subject";
    }
    if (!currentUser) {
      return "awaiting-convex-user";
    }
    return "authenticated";
  }, [currentUser, isLoaded, isSignedIn, user, userCreationLoading]);

  const result = useMemo<UseAuthStateReturn>(() => {
    switch (authPhase) {
      case "loading":
        return {
          userId: null,
          isAuthenticated: false,
          isLoading: true,
        };
      case "signed-out":
      case "missing-subject":
        return {
          userId: null,
          isAuthenticated: false,
          isLoading: false,
        };
      case "awaiting-convex-user":
        return {
          userId: null,
          isAuthenticated: true,
          isLoading: true,
        };
      case "authenticated":
        return {
          userId: currentUser!._id,
          isAuthenticated: true,
          isLoading: false,
        };
    }
  }, [authPhase, currentUser]);

  useEffect(() => {
    const prevState = prevStateRef.current;
    const prevPhase = prevPhaseRef.current;

    if (process.env.NODE_ENV === "development" && prevPhase !== authPhase) {
      switch (authPhase) {
        case "loading":
          logger.debug("[useAuthState] Auth loading...", {
            authLoaded: isLoaded,
            userCreationLoading,
          });
          break;
        case "signed-out":
          logger.debug("[useAuthState] User signed out");
          break;
        case "missing-subject":
          logger.warn("[useAuthState] Edge case: User object exists but no ID found", { user });
          break;
        case "awaiting-convex-user":
          logger.warn("[useAuthState] Authenticated session but Convex user not ready:", {
            subjectId: user?.id,
            currentUser,
          });
          break;
        case "authenticated":
          logger.debug("[useAuthState] User authenticated with Convex ID:", {
            convexId: result.userId,
            subjectId: user?.id,
            previousState: prevState,
          });
          break;
      }
    }

    if (authPhase === "awaiting-convex-user" && prevState?.isLoading && prevPhase !== authPhase) {
      const subjectHash = user?.id ? hashIdentifier(user.id) : "unknown";
      captureClientException(
        new Error("Auth edge case: session authenticated but Convex user not found"),
        {
          tags: {
            error_type: "auth_user_not_found",
            subject_hash: subjectHash,
          },
          extras: {
            subjectHash,
            emailVerified: user?.emailVerified,
            userCreationLoading,
            hasCurrentUser: !!currentUser,
          },
          level: "warning",
        },
      );
    }

    prevPhaseRef.current = authPhase;
    prevStateRef.current = result;
  }, [authPhase, currentUser, isLoaded, result, user, userCreationLoading]);

  return result;
}
