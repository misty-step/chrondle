import { NextResponse } from "next/server";
import { HeadlessGameError } from "./classicEngine";
import { headlessError } from "./validation";
import type { HeadlessErrorBody } from "./types";

export function handleHeadlessError(error: unknown): NextResponse<HeadlessErrorBody> {
  if (error instanceof HeadlessGameError) {
    return headlessError(error.status, error.code, error.message, error.details);
  }
  return headlessError(500, "INTERNAL_ERROR", "An unexpected error occurred.");
}
