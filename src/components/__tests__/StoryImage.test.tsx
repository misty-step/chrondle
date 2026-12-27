import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StoryImage } from "../StoryImage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("reserves the plate during lookup and falls back to type on missing art", async () => {
  const print = "b".repeat(20);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(print))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const { container, rerender } = render(
    <StoryImage story="First" year={123} className="year-art" />,
  );
  expect(container.querySelector(".year-art[data-print-pending]")).toBeTruthy();
  await waitFor(() => expect(container.firstElementChild).toHaveAttribute("data-print", print));
  rerender(<StoryImage story="Second" year={123} className="year-art" />);
  expect(container.querySelector("[data-print]")).toBeNull();
  await waitFor(() => expect(container).toBeEmptyDOMElement());
});
