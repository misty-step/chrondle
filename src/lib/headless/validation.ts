import { NextResponse } from "next/server";
import { GAME_CONFIG } from "@/lib/constants";
import { isCalendarYear } from "@/lib/calendarYear";
import { getUTCDateString } from "@/lib/time/dailyDate";
import { HEADLESS_API_VERSION, type HeadlessErrorBody, type YearBounds } from "./types";

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function getYearBounds(): YearBounds {
  return {
    min: GAME_CONFIG.MIN_YEAR,
    max: GAME_CONFIG.MAX_YEAR,
    excludesZero: true,
  };
}

export function headlessJson<T>(
  data: T,
  options: { status?: number; cacheControl?: string; headers?: Record<string, string> } = {},
): NextResponse<T> {
  const { status = 200, cacheControl = "no-store", headers = {} } = options;
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": cacheControl,
      "X-Chrondle-API-Version": HEADLESS_API_VERSION,
      ...headers,
    },
  });
}

export function headlessError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): NextResponse<HeadlessErrorBody> {
  const body: HeadlessErrorBody = {
    error: details ? { code, message, details } : { code, message },
  };
  return headlessJson(body, { status, cacheControl: "no-store" });
}

export type JsonBodyResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; response: NextResponse<HeadlessErrorBody> };

/**
 * Parses an optional JSON object request body.
 * Treats empty bodies cleanly as `{}` so optional-body endpoints work with or without `{}`.
 */
export async function parseOptionalJsonObject(request: Request): Promise<JsonBodyResult> {
  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: headlessError(400, "INVALID_JSON", "Could not read request body."),
    };
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: true, value: {} };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      response: headlessError(400, "INVALID_JSON", "Request body must be valid JSON."),
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      response: headlessError(400, "INVALID_JSON", "Request body must be a JSON object."),
    };
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}

export function extractSessionToken(
  request: Request,
  body?: Record<string, unknown>,
): string | null {
  const headerToken = request.headers.get("x-chrondle-session")?.trim();
  if (headerToken) return headerToken;

  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer chr1.")) {
    return authHeader.slice(7).trim();
  }

  if (body && typeof body.sessionToken === "string" && body.sessionToken.trim()) {
    return body.sessionToken.trim();
  }

  const url = new URL(request.url);
  const queryToken = url.searchParams.get("sessionToken")?.trim();
  if (queryToken) return queryToken;

  return null;
}

export type YearParseResult =
  | { ok: true; year: number }
  | { ok: false; status: number; code: string; message: string; details?: Record<string, unknown> };

/**
 * Parses either a signed integer year (negative = BC, positive = AD) or `{ year, era }`.
 * Rejects year 0, non-integers, invalid eras, and out-of-range years.
 */
export function parseGuessYearInput(body: Record<string, unknown>): YearParseResult {
  const rawYear = body.year;
  const rawEra = body.era;

  if (typeof rawYear !== "number" || !Number.isFinite(rawYear) || !Number.isInteger(rawYear)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_YEAR",
      message: "Field 'year' must be a finite nonzero integer.",
    };
  }

  if (rawYear === 0) {
    return {
      ok: false,
      status: 400,
      code: "YEAR_ZERO_FORBIDDEN",
      message:
        "Year 0 does not exist in Chrondle. Historical years run from 1 BC (-1) directly to 1 AD (1).",
      details: { minYear: GAME_CONFIG.MIN_YEAR, maxYear: GAME_CONFIG.MAX_YEAR },
    };
  }

  let normalizedYear = rawYear;

  if (rawEra !== undefined) {
    if (typeof rawEra !== "string") {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ERA",
        message: "Field 'era' must be 'BC' or 'AD' (or 'BCE'/'CE').",
      };
    }

    const eraUpper = rawEra.trim().toUpperCase();
    if (!["BC", "AD", "BCE", "CE"].includes(eraUpper)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_ERA",
        message: "Field 'era' must be 'BC' or 'AD' (or 'BCE'/'CE').",
      };
    }

    if (rawYear < 0) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_YEAR",
        message:
          "When 'era' is specified, 'year' must be a positive integer (e.g. { year: 44, era: 'BC' }).",
      };
    }

    normalizedYear = eraUpper === "BC" || eraUpper === "BCE" ? -rawYear : rawYear;
  }

  if (!isCalendarYear(normalizedYear)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_YEAR",
      message: "Year must be a safe nonzero integer.",
    };
  }

  const bounds = getYearBounds();
  if (normalizedYear < bounds.min || normalizedYear > bounds.max) {
    return {
      ok: false,
      status: 400,
      code: "YEAR_OUT_OF_RANGE",
      message: `Year must be between ${bounds.min} (${Math.abs(bounds.min)} BC) and ${bounds.max} (${bounds.max} AD), excluding 0.`,
      details: {
        received: normalizedYear,
        minYear: bounds.min,
        maxYear: bounds.max,
      },
    };
  }

  return { ok: true, year: normalizedYear };
}

export function isValidCalendarDateString(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Latest date string currently open anywhere on Earth (UTC+14 timezone boundary).
 */
export function getLatestPlayableDateString(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + 14 * 60 * 60 * 1000);
  return getUTCDateString(shifted);
}

export type DateParseResult =
  | { ok: true; date: string; defaulted: boolean }
  | { ok: false; status: number; code: string; message: string; details?: Record<string, unknown> };

export function parseDailyDateInput(
  rawDate: string | null | undefined,
  now: Date = new Date(),
): DateParseResult {
  if (rawDate === null || rawDate === undefined || rawDate.trim() === "") {
    return { ok: true, date: getUTCDateString(now), defaulted: true };
  }

  const trimmed = rawDate.trim();
  if (!isValidCalendarDateString(trimmed)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_DATE",
      message: "Date must be a valid calendar date in YYYY-MM-DD format.",
      details: { received: rawDate },
    };
  }

  const maxAllowed = getLatestPlayableDateString(now);
  if (trimmed > maxAllowed) {
    return {
      ok: false,
      status: 400,
      code: "DATE_OUT_OF_WINDOW",
      message: `Requested date ${trimmed} is not published yet. Latest playable date is ${maxAllowed}.`,
      details: { received: trimmed, maxAllowed },
    };
  }

  return { ok: true, date: trimmed, defaulted: false };
}

export function parsePositiveIntParam(
  raw: string | null | undefined,
  field: string,
  options: { min?: number; max?: number; fallback?: number } = {},
): { ok: true; value: number } | { ok: false; response: NextResponse<HeadlessErrorBody> } {
  const { min = 1, max = Number.MAX_SAFE_INTEGER, fallback } = options;

  if ((raw === null || raw === undefined || raw === "") && fallback !== undefined) {
    return { ok: true, value: fallback };
  }

  if (!raw || !/^\d+$/.test(raw)) {
    return {
      ok: false,
      response: headlessError(
        400,
        "INVALID_PARAMETER",
        `Parameter '${field}' must be a positive integer.`,
      ),
    };
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return {
      ok: false,
      response: headlessError(
        400,
        "INVALID_PARAMETER",
        `Parameter '${field}' must be an integer between ${min} and ${max}.`,
        { field, min, max },
      ),
    };
  }

  return { ok: true, value: parsed };
}
