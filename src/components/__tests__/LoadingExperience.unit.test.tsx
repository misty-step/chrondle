import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingShell } from "../LoadingShell";

describe("Opening a page", () => {
  it("shows the masthead and a single, illustrated status while navigating", () => {
    render(<LoadingShell intent="order" message="Opening Order…" />);

    expect(screen.getByRole("link", { name: "Chrondle" })).toHaveAttribute("href", "/?all=1");
    expect(screen.getByRole("status")).toHaveTextContent("Opening Order…");
    expect(screen.getByRole("status")).toHaveClass("order");
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("status"));
    expect(screen.getByRole("main").querySelector(".print")).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps a game's existing main and header when loaded inline", () => {
    render(
      <main>
        <LoadingShell inline intent="classic" message="Opening Classic…" />
      </main>,
    );

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Opening Classic…");
  });
});
