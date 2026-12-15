import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoadingScreen } from "../LoadingScreen";
import { LoadingShell } from "../LoadingShell";

describe("Loading modules", () => {
  it("continues the server's page immediately when the client takes over", () => {
    const props = {
      message: "Loading Order puzzle…",
      subMessage: "Restoring your progress",
      intent: "order",
    } as const;

    const { rerender, container } = render(<LoadingShell {...props} />);
    const fallback = container.innerHTML;
    rerender(<LoadingScreen {...props} />);
    expect(container.innerHTML).toBe(fallback);
    expect(screen.getByRole("status")).toHaveTextContent("Restoring your progress");
  });

  it("honors a requested delay for very short operations", () => {
    render(<LoadingScreen message="Delayed" delayMs={1000} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
