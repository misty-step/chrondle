/**
 * Unit tests for anonymous streak validation
 *
 * These tests ensure the server properly validates untrusted client data
 * to prevent arbitrary streak inflation and security vulnerabilities.
 */

import { describe, it, expect } from "vitest";

import { validateAnonymousStreak } from "../../migration/anonymous";
import { getUTCDateString } from "../streakCalculation";

const FIRST_PUZZLE = "2025-07-01";

describe("Anonymous Streak Validation", () => {
  describe("Date Format Validation", () => {
    it("should accept valid ISO date format (YYYY-MM-DD)", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(1, today);
      expect(result.isValid).toBe(true);
    });

    it("should reject invalid date format", () => {
      const result = validateAnonymousStreak(1, "2025/10/09");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date format");
    });

    it("should reject malformed dates", () => {
      const result = validateAnonymousStreak(1, "not-a-date");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date format");
    });

    it("should reject impossible dates (month 13)", () => {
      const result = validateAnonymousStreak(1, "2025-13-01");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date");
    });

    it("should reject impossible dates (day 32)", () => {
      const result = validateAnonymousStreak(1, "2025-10-32");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date");
    });

    it("should reject empty date string", () => {
      const result = validateAnonymousStreak(1, "");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date format");
    });
  });

  describe("Date Plausibility Validation", () => {
    it("should accept tomorrow in UTC, which is already today further east", () => {
      const tomorrow = getUTCDateString(new Date(Date.now() + 86_400_000));
      expect(validateAnonymousStreak(1, tomorrow).isValid).toBe(true);
    });

    it("should reject dates no player's calendar has reached", () => {
      const result = validateAnonymousStreak(
        1,
        getUTCDateString(new Date(Date.now() + 2 * 86_400_000)),
      );
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("future");
    });

    it("should accept a streak that ended long ago", () => {
      expect(validateAnonymousStreak(10, "2025-09-30", FIRST_PUZZLE).isValid).toBe(true);
    });

    it("should accept date exactly 90 days ago", () => {
      const ninetyDaysAgo = new Date();
      ninetyDaysAgo.setUTCDate(ninetyDaysAgo.getUTCDate() - 90);
      const dateString = getUTCDateString(ninetyDaysAgo);

      const result = validateAnonymousStreak(1, dateString);
      expect(result.isValid).toBe(true);
    });

    it("should accept yesterday's date", () => {
      const yesterday = new Date();
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      const yesterdayString = getUTCDateString(yesterday);

      const result = validateAnonymousStreak(1, yesterdayString);
      expect(result.isValid).toBe(true);
    });

    it("should accept today's date", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(1, today);
      expect(result.isValid).toBe(true);
    });
  });

  describe("Streak Count Validation", () => {
    it("should reject negative streak counts", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(-1, today);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("negative");
    });

    it("should accept streak count of 0", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(0, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept streak count of 1", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(1, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept reasonable streak (30 days)", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(30, today);
      expect(result.isValid).toBe(true);
    });

    it("should reject fractional and non-finite counts", () => {
      const today = getUTCDateString(new Date());
      for (const count of [1.5, NaN, Infinity]) {
        expect(validateAnonymousStreak(count, today).isValid).toBe(false);
      }
    });

    it("should accept a streak reaching back to the first puzzle, and not one day more", () => {
      expect(validateAnonymousStreak(400, "2026-08-04", FIRST_PUZZLE).isValid).toBe(true);
      const result = validateAnonymousStreak(401, "2026-08-04", FIRST_PUZZLE);
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("before the first puzzle");
    });
  });

  describe("Streak-to-Date Consistency Validation", () => {
    it("should accept 1-day streak with today's date", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(1, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept 7-day streak with date 7 days ago within window", () => {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
      const dateString = getUTCDateString(sevenDaysAgo);

      const result = validateAnonymousStreak(7, dateString);
      expect(result.isValid).toBe(true);
    });

    it("should accept a 90-day streak ending today", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(90, today);
      expect(result.isValid).toBe(true);
    });
  });

  describe("Security Attack Vectors", () => {
    it("should prevent arbitrary streak inflation", () => {
      const result = validateAnonymousStreak(10_000, getUTCDateString(new Date()), FIRST_PUZZLE);
      expect(result.isValid).toBe(false);
    });

    it("should prevent future date manipulation", () => {
      const futureDate = "2099-01-01";
      const result = validateAnonymousStreak(100, futureDate);
      expect(result.isValid).toBe(false);
    });

    it("should prevent ancient date manipulation", () => {
      const result = validateAnonymousStreak(10, "2020-01-01", FIRST_PUZZLE);
      expect(result.isValid).toBe(false);
    });

    it("should prevent SQL injection attempts in date string", () => {
      const result = validateAnonymousStreak(1, "2025-10-09'; DROP TABLE users; --");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date format");
    });

    it("should prevent XSS attempts in date string", () => {
      const result = validateAnonymousStreak(1, "<script>alert('xss')</script>");
      expect(result.isValid).toBe(false);
      expect(result.reason).toContain("Invalid date format");
    });
  });

  describe("Edge Cases", () => {
    it("should handle leap year dates correctly", () => {
      const result = validateAnonymousStreak(1, "2024-02-29");
      expect(result.isValid).toBe(true);
    });

    it("should reject non-leap year Feb 29", () => {
      const result = validateAnonymousStreak(1, "2025-02-29");
      expect(result.isValid).toBe(false);
    });

    it("should handle month boundaries correctly", () => {
      const result = validateAnonymousStreak(1, "2025-01-31");
      expect(result.isValid).toBe(true);
    });

    it("should handle year boundaries correctly", () => {
      const result = validateAnonymousStreak(1, "2024-12-31");
      expect(result.isValid).toBe(true);
    });
  });

  describe("Realistic Use Cases", () => {
    it("should accept new user with 1-day streak today", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(1, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept user with 5-day streak ending today", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(5, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept user with 30-day streak ending today", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(30, today);
      expect(result.isValid).toBe(true);
    });

    it("should accept user signing in after 1 week of anonymous play", () => {
      const today = getUTCDateString(new Date());
      const result = validateAnonymousStreak(7, today);
      expect(result.isValid).toBe(true);
    });
  });
});
