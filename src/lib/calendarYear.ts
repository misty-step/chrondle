/** Historical years have no zero. Use a continuous axis only for arithmetic. */
export function isCalendarYear(year: number): boolean {
  return Number.isSafeInteger(year) && year !== 0;
}

export function yearIndex(year: number): number {
  return year < 0 ? year + 1 : year;
}

export function yearDistance(a: number, b: number): number {
  return Math.abs(yearIndex(a) - yearIndex(b));
}

export function shiftYear(start: number, offset: number): number {
  const index = yearIndex(start) + offset;
  return index <= 0 ? index - 1 : index;
}
