import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("convex/react", () => ({
  ConvexReactClient: class MockConvexReactClient {
    constructor(_url: string) {}
  },
  ConvexProviderWithAuth: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="convex-provider">{children}</div>
  ),
}));

vi.mock("@/lib/auth/client", () => ({
  useConvexBetterAuth: () => ({
    isLoading: false,
    isAuthenticated: false,
    fetchAccessToken: async () => null,
  }),
  useAppAuth: () => ({
    isLoaded: true,
    isSignedIn: false,
    userId: null,
    user: null,
    refetch: async () => {},
  }),
}));

vi.mock("@/components/SessionThemeProvider", () => ({
  SessionThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/ErrorBoundary", () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/UserCreationProvider", () => ({
  UserCreationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/components/providers/MigrationProvider", () => ({
  MigrationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/use-toast", () => ({
  ToastProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const ORIGINAL_CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;

async function loadProviders() {
  vi.resetModules();
  return await import("@/components/providers");
}

describe("Providers", () => {
  afterEach(() => {
    cleanup();

    if (ORIGINAL_CONVEX_URL === undefined) {
      delete process.env.NEXT_PUBLIC_CONVEX_URL;
    } else {
      process.env.NEXT_PUBLIC_CONVEX_URL = ORIGINAL_CONVEX_URL;
    }
  });

  it("renders configuration error when required public env vars are missing", async () => {
    delete process.env.NEXT_PUBLIC_CONVEX_URL;

    const { Providers } = await loadProviders();

    render(
      <Providers>
        <div>app-shell</div>
      </Providers>,
    );

    expect(screen.getByText("Configuration Error")).toBeInTheDocument();
    expect(screen.getByText("NEXT_PUBLIC_CONVEX_URL")).toBeInTheDocument();
    expect(screen.queryByText("app-shell")).not.toBeInTheDocument();
  });

  it("renders the application tree when NEXT_PUBLIC_CONVEX_URL exists", async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = "https://example.convex.cloud";

    const { Providers } = await loadProviders();

    render(
      <Providers>
        <div>app-shell</div>
      </Providers>,
    );

    expect(screen.getByTestId("convex-provider")).toBeInTheDocument();
    expect(screen.getByText("app-shell")).toBeInTheDocument();
  });

  it("reads env vars at render time instead of import time", async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = "https://example.convex.cloud";

    const { Providers } = await loadProviders();

    const { rerender } = render(
      <Providers>
        <div>app-shell</div>
      </Providers>,
    );

    expect(screen.getByText("app-shell")).toBeInTheDocument();

    delete process.env.NEXT_PUBLIC_CONVEX_URL;

    rerender(
      <Providers>
        <div>app-shell</div>
      </Providers>,
    );

    expect(screen.getByText("Configuration Error")).toBeInTheDocument();
    expect(screen.queryByText("app-shell")).not.toBeInTheDocument();
  });

  it("treats blank public env vars as missing configuration", async () => {
    process.env.NEXT_PUBLIC_CONVEX_URL = "   ";

    const { Providers } = await loadProviders();

    render(
      <Providers>
        <div>app-shell</div>
      </Providers>,
    );

    expect(screen.getByText("Configuration Error")).toBeInTheDocument();
    expect(screen.getByText("NEXT_PUBLIC_CONVEX_URL")).toBeInTheDocument();
    expect(screen.queryByText("app-shell")).not.toBeInTheDocument();
  });
});
