import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("@/components/AppHeader", () => ({
  AppHeader: () => null,
}));

vi.mock("@/components/Footer", () => ({
  Footer: () => null,
}));

vi.mock("@/app/(app)/admin/dashboard/components/AdminTabs", () => ({
  AdminTabs: () => null,
}));

import { dynamic } from "@/app/(app)/admin/dashboard/page";

describe("AdminDashboardPage module", () => {
  it("forces dynamic rendering for request-time session verification", () => {
    expect(dynamic).toBe("force-dynamic");
  });
});
