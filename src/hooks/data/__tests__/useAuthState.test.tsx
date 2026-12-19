import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useAuthState } from "../useAuthState";
import * as authClient from "@/lib/auth/client";
import * as userCreationProvider from "@/components/UserCreationProvider";
import * as reporter from "@/observability/reporter";
import type { ClientAuthUser } from "@/lib/auth/client";
import type { Doc } from "../../../../convex/_generated/dataModel";

vi.mock("@/lib/auth/client", () => ({
  useAppAuth: vi.fn(),
}));

vi.mock("@/components/UserCreationProvider", () => ({
  useUserCreation: vi.fn(),
}));

vi.mock("@/observability/reporter", () => ({
  captureClientException: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const makeAuthUser = (id = "ba_123"): ClientAuthUser => ({
  id,
  email: "test@example.com",
  displayEmail: "test@example.com",
  emailVerified: true,
  name: "",
  role: "user",
  isAdmin: false,
});

describe("useAuthState", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(authClient.useAppAuth).mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
      user: null,
      refetch: vi.fn(),
    });

    vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
      currentUser: null,
      userCreationLoading: false,
      userCreated: false,
      userCreationError: null,
      isUserReady: false,
    });
  });

  describe("loading state", () => {
    it("should return isLoading: true when session is not loaded", () => {
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: false,
        isSignedIn: false,
        userId: null,
        user: null,
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.isLoading).toBe(true);
      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.userId).toBeNull();
    });

    it("waits for a slow signed-in session without briefly enabling anonymous play", () => {
      vi.useFakeTimers();
      try {
        vi.mocked(authClient.useAppAuth).mockReturnValue({
          isLoaded: false,
          isSignedIn: false,
          userId: null,
          user: null,
          refetch: vi.fn(),
        });
        const { result, rerender, unmount } = renderHook(() => useAuthState());
        act(() => vi.advanceTimersByTime(10000));
        expect(result.current.isLoading).toBe(true);
        const sessionUser = makeAuthUser("ba_123");
        const convexUser = { _id: "convex_456" } as Doc<"users">;
        vi.mocked(authClient.useAppAuth).mockReturnValue({
          isLoaded: true,
          isSignedIn: true,
          userId: sessionUser.id,
          user: sessionUser,
          refetch: vi.fn(),
        });
        vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
          currentUser: convexUser,
          userCreationLoading: false,
          userCreated: true,
          userCreationError: null,
          isUserReady: true,
        });
        rerender();
        expect(result.current).toEqual({
          isLoading: false,
          isAuthenticated: true,
          userId: "convex_456",
        });
        unmount();
      } finally {
        vi.useRealTimers();
      }
    });

    it("should return isLoading: true when userCreationLoading is true", () => {
      const sessionUser = makeAuthUser();
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });

      vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
        currentUser: null,
        userCreationLoading: true,
        userCreated: false,
        userCreationError: null,
        isUserReady: false,
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.isLoading).toBe(true);
    });
  });

  describe("signed out state", () => {
    it("should return isAuthenticated: false, userId: null when not signed in", () => {
      const { result } = renderHook(() => useAuthState());

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.userId).toBeNull();
      expect(result.current.isLoading).toBe(false);
    });

    it("should return isAuthenticated: false when user object is null", () => {
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: null,
        user: null,
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.userId).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("should handle user object with no ID", () => {
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: "",
        user: makeAuthUser(""),
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.isAuthenticated).toBe(false);
      expect(result.current.userId).toBeNull();
      expect(result.current.isLoading).toBe(false);
    });

    it("should handle authenticated session with missing Convex user", () => {
      const sessionUser = makeAuthUser();
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.isLoading).toBe(true);
      expect(result.current.userId).toBeNull();
    });

    it("reports when transitioning from loading to missing Convex user", () => {
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: false,
        isSignedIn: false,
        userId: null,
        user: null,
        refetch: vi.fn(),
      });

      const { rerender } = renderHook(() => useAuthState());
      expect(reporter.captureClientException).not.toHaveBeenCalled();

      const sessionUser = makeAuthUser("ba_123");
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });

      rerender();

      expect(reporter.captureClientException).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({
          tags: expect.objectContaining({
            error_type: "auth_user_not_found",
            subject_hash: expect.stringMatching(/^[0-9a-f]{8}$/),
          }),
        }),
      );
      const [, context] = vi.mocked(reporter.captureClientException).mock.calls[0];
      expect(context?.extras).toEqual(
        expect.objectContaining({
          subjectHash: expect.stringMatching(/^[0-9a-f]{8}$/),
          emailVerified: true,
          userCreationLoading: false,
          hasCurrentUser: false,
        }),
      );
      expect(context?.extras).not.toHaveProperty("email");
    });
  });

  describe("authenticated state", () => {
    it("should return Convex user ID (not external auth subject)", () => {
      const sessionUser = makeAuthUser("ba_123");
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });

      vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
        currentUser: { _id: "convex_456" } as Doc<"users">,
        userCreationLoading: false,
        userCreated: true,
        userCreationError: null,
        isUserReady: true,
      });

      const { result } = renderHook(() => useAuthState());

      expect(result.current.userId).toBe("convex_456");
      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.isLoading).toBe(false);
    });
  });

  describe("state stability", () => {
    it("should return stable reference when deps unchanged (useMemo)", () => {
      const sessionUser = makeAuthUser("ba_123");
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });
      const convexUser = { _id: "convex_456" } as Doc<"users">;
      vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
        currentUser: convexUser,
        userCreationLoading: false,
        userCreated: true,
        userCreationError: null,
        isUserReady: true,
      });

      const { result, rerender } = renderHook(() => useAuthState());

      const firstResult = result.current;
      rerender();
      const secondResult = result.current;

      expect(firstResult).toBe(secondResult);
    });

    it("should return new reference when deps change", () => {
      const sessionUser = makeAuthUser("ba_123");
      vi.mocked(authClient.useAppAuth).mockReturnValue({
        isLoaded: true,
        isSignedIn: true,
        userId: sessionUser.id,
        user: sessionUser,
        refetch: vi.fn(),
      });

      vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
        currentUser: { _id: "convex_456" } as Doc<"users">,
        userCreationLoading: false,
        userCreated: true,
        userCreationError: null,
        isUserReady: true,
      });

      const { result, rerender } = renderHook(() => useAuthState());
      const firstResult = result.current;

      vi.mocked(userCreationProvider.useUserCreation).mockReturnValue({
        currentUser: { _id: "convex_789" } as Doc<"users">,
        userCreationLoading: false,
        userCreated: true,
        userCreationError: null,
        isUserReady: true,
      });

      rerender();
      const secondResult = result.current;

      expect(secondResult.userId).toBe("convex_789");
      expect(firstResult.userId).toBe("convex_456");
    });
  });
});
