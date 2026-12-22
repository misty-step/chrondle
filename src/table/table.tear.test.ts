// @vitest-environment node
import { describe, expect, it } from "vitest";
import { apply } from "./game";
import { runTableModel } from "./tableModel";

describe("Tear: the invitation is turn one", () => {
  it("keeps every early guess and every answer safe across random tables", async () => {
    const report = await runTableModel(apply, process.env.TABLE_REPLAY);
    expect(report.status).toBe("passed");
  });
  it("catches a table that forgets the guess made before the host starts", async () => {
    const forgetful: typeof apply = (room, code, input, now, cards) => {
      const next = apply(room, code, input, now, cards);
      if (input.action === "start") for (const p of next.players) if (p.pick) p.pick = undefined;
      return next;
    };
    await expect(runTableModel(forgetful)).rejects.toThrow("AssertionFailed");
  });
});
