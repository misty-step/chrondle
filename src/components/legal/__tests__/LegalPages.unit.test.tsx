import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/(app)/privacy/page";
import TermsPage from "@/app/(app)/terms/page";

vi.mock("@/components/AppHeader", () => ({
  AppHeader: () => <header data-testid="app-header">Header</header>,
}));

vi.mock("@/components/Footer", () => ({
  Footer: () => <footer data-testid="footer">Footer</footer>,
}));

describe("Legal pages", () => {
  it("renders plain-English Privacy Policy disclosures for Misty Step services", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveTextContent("Misty Step");
    expect(main).toHaveTextContent("Better Auth");
    expect(main).toHaveTextContent("passkey");
    expect(main).toHaveTextContent("Cloudflare R2");
    expect(main).toHaveTextContent("Stripe");
    expect(main).toHaveTextContent("PostHog");
    expect(main).toHaveTextContent("Sentry");
    expect(screen.getAllByRole("link", { name: "hello@mistystep.io" })[0]).toHaveAttribute(
      "href",
      "mailto:hello@mistystep.io",
    );
    expect(screen.getByRole("link", { name: "Read Terms of Service" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("renders plain-English Terms of Service with MIT license and Tennessee governing law", () => {
    render(<TermsPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveTextContent("Misty Step");
    expect(main).toHaveTextContent("State of Tennessee");
    expect(main).toHaveTextContent("MIT License");
    expect(main).toHaveTextContent("Stripe");
    expect(main).toHaveTextContent("Better Auth");
    expect(main).toHaveTextContent("Cloudflare R2");
    expect(screen.getAllByRole("link", { name: "hello@mistystep.io" })[0]).toHaveAttribute(
      "href",
      "mailto:hello@mistystep.io",
    );
    expect(screen.getByRole("link", { name: "Read Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });
});
