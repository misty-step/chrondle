// @vitest-environment node
import { describe, expect, it } from "vitest";
import { runContinuityTearModel } from "./continuityModel";

describe("Tear: account continuity, anti-hijack, Stripe, and Atlas R2 invariants", () => {
  it("preserves legacy identity, billing, and Atlas keepsakes across random auth histories", async () => {
    const report = await runContinuityTearModel(process.env.CONTINUITY_REPLAY);
    expect(report.status).toBe("passed");
  });
});
