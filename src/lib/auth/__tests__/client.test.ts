import { describe, expect, it } from "vitest";
import { unwrapAuthError } from "../client";

describe("unwrapAuthError", () => {
  it("replaces raw AUTH_CANCELLED passkey library text with plain-English guidance", () => {
    const fallback =
      "No Chrondle passkey was used on this device. Try again, or use an email sign-in link above.";
    expect(unwrapAuthError({ code: "AUTH_CANCELLED", message: "Auth cancelled" }, fallback)).toBe(
      fallback,
    );
    expect(unwrapAuthError({ message: "Auth cancelled" }, fallback)).toBe(fallback);
  });

  it("replaces schema-prefixed invalid email errors with plain-English copy", () => {
    expect(unwrapAuthError({ message: "[body.email] Invalid email address" }, "Fallback")).toBe(
      "Enter a valid email address, like you@example.com.",
    );
  });

  it("strips generic schema field prefixes", () => {
    expect(unwrapAuthError({ message: "[body.name] Name is too long" }, "Fallback")).toBe(
      "Name is too long",
    );
  });
});
