import { getServerAuthToken } from "@/lib/auth/server";
import { ConvexHttpClient } from "convex/browser";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticateConvexClient } from "../convexAuth";

vi.mock("@/lib/auth/server", () => ({ getServerAuthToken: vi.fn() }));
afterEach(() => vi.resetAllMocks());

describe("request-scoped backend authentication", () => {
  it("requests a Better Auth JWT and sets only that request's client", async () => {
    vi.mocked(getServerAuthToken).mockResolvedValue("synthetic-session-a");
    const a = new ConvexHttpClient("https://backend.example.invalid");
    const b = new ConvexHttpClient("https://backend.example.invalid");
    const setA = vi.spyOn(a, "setAuth");
    const setB = vi.spyOn(b, "setAuth");
    await authenticateConvexClient(a);
    expect(getServerAuthToken).toHaveBeenCalledWith(undefined);
    expect(setA).toHaveBeenCalledWith("synthetic-session-a");
    expect(setB).not.toHaveBeenCalled();
  });

  it("refuses a missing verified token before setting client authentication", async () => {
    vi.mocked(getServerAuthToken).mockResolvedValue(null);
    const client = new ConvexHttpClient("https://backend.example.invalid");
    const setAuth = vi.spyOn(client, "setAuth");
    await expect(authenticateConvexClient(client)).rejects.toThrow("Missing authentication token");
    expect(setAuth).not.toHaveBeenCalled();
  });
});
