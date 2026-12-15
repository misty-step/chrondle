import { it, expect } from "vitest";
import { yearDistance, shiftYear } from "../eraUtils";

it("crosses between 1 BC and 1 AD without inventing a year", () => {
  expect(yearDistance(-241, 1957)).toBe(2197);
  expect(yearDistance(-1, 1)).toBe(1);
  expect(shiftYear(-1, 1)).toBe(1);
  expect(shiftYear(1, -1)).toBe(-1);
  expect(shiftYear(-20, 49)).toBe(30);
  expect(shiftYear(30, -49)).toBe(-20);
});
