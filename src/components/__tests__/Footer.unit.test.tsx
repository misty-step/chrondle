import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "../Footer";

describe("Footer", () => {
  it("credits the studio by name and offers one direct email action", () => {
    render(<Footer />);
    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent("By Misty Step");
    expect(screen.getByRole("link", { name: "Misty Step" })).toHaveAttribute(
      "href",
      "https://mistystep.io",
    );
    expect(screen.getByRole("link", { name: "Contact" })).toHaveAttribute(
      "href",
      "mailto:hello@mistystep.io",
    );
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
    expect(footer).not.toHaveTextContent("@");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
