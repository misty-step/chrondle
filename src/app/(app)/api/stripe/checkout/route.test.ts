import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({
  session: null as {
    user: {
      id: string;
      email: string;
      displayEmail: string | null;
      emailVerified: boolean;
      name: string;
      role: string;
      isAdmin: boolean;
      createdAt: Date;
    };
    session: { id: string; userId: string; expiresAt: Date };
  } | null,
  query: vi.fn(),
  mutation: vi.fn(),
  createCheckoutSession: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: async () => mocks.session,
}));

vi.mock("@/lib/convexAuth", () => ({
  authenticateConvexClient: async () => {},
}));

vi.mock("@/lib/convexServer", () => ({
  requireConvexClient: () => ({
    query: mocks.query,
    mutation: mocks.mutation,
  }),
  api: {
    users: {
      getCurrentUser: "users:getCurrentUser",
      getOrCreateCurrentUser: "users:getOrCreateCurrentUser",
    },
  },
}));

vi.mock("@/lib/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stripe")>();
  return {
    ...actual,
    getStripe: () => ({
      checkout: {
        sessions: {
          create: mocks.createCheckoutSession,
        },
      },
    }),
  };
});

function makeRequest(body: unknown) {
  return new NextRequest("https://www.chrondle.app/api/stripe/checkout", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://www.chrondle.app",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/stripe/checkout", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mocks.session = {
      user: {
        id: "ba_user_123",
        email: "player@example.com",
        displayEmail: "player@example.com",
        emailVerified: true,
        name: "Player",
        role: "user",
        isAdmin: false,
        createdAt: new Date(0),
      },
      session: { id: "sess_1", userId: "ba_user_123", expiresAt: new Date(Date.now() + 60_000) },
    };
    mocks.query.mockReset();
    mocks.mutation.mockReset();
    mocks.createCheckoutSession.mockReset();
    process.env.STRIPE_SECRET_KEY = "sk_test_mock_key";
    process.env.STRIPE_PRICE_MONTHLY = "price_monthly_123";
    process.env.STRIPE_PRICE_ANNUAL = "price_annual_456";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("rejects unauthenticated callers with 401", async () => {
    mocks.session = null;
    const res = await POST(makeRequest({ plan: "monthly" }));
    expect(res.status).toBe(401);
  });

  it("rejects invalid plans with 400", async () => {
    const res = await POST(makeRequest({ plan: "weekly" }));
    expect(res.status).toBe(400);
  });

  it("returns 503 with a clear message when Stripe billing is not configured", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    mocks.query.mockResolvedValueOnce({ _id: "convex_user_1" });
    const res = await POST(makeRequest({ plan: "monthly" }));
    expect(res.status).toBe(503);
    const json = (await res.json()) as { error?: string; code?: string };
    expect(json.code).toBe("stripe_unconfigured");
    expect(json.error).toContain("preview environment");
  });

  it("sets client_reference_id and authSubject metadata and reuses existing stripeCustomerId", async () => {
    mocks.query.mockResolvedValueOnce({
      _id: "convex_user_legacy",
      stripeCustomerId: "cus_existing_789",
    });
    mocks.createCheckoutSession.mockResolvedValueOnce({
      url: "https://checkout.stripe.com/c/pay/cs_test_123",
    });

    const res = await POST(makeRequest({ plan: "annual" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "https://checkout.stripe.com/c/pay/cs_test_123" });
    expect(mocks.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        client_reference_id: "ba_user_123",
        customer: "cus_existing_789",
        subscription_data: expect.objectContaining({
          metadata: {
            authSubject: "ba_user_123",
            plan: "annual",
          },
        }),
      }),
    );
    const callArgs = mocks.createCheckoutSession.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(callArgs.customer_email).toBeUndefined();
  });
});
