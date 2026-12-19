#!/usr/bin/env node
/**
 * Production Authentication Verification Script (Better Auth + D1 + ES256 JWKS)
 *
 * Usage: node scripts/verify-auth-production.mjs [--production]
 */

import { config } from "dotenv";
import { existsSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const isProduction = args.includes("--production");
const envFile = isProduction ? ".env.production" : ".env.local";
const envPath = join(process.cwd(), envFile);

if (existsSync(envPath)) {
  config({ path: envPath });
}

const failures = [];
const secret = process.env.BETTER_AUTH_SECRET?.trim();
if (!secret || secret.length < 32) {
  failures.push("BETTER_AUTH_SECRET must be set (minimum 32 characters)");
}

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();
if (!convexUrl) {
  failures.push("NEXT_PUBLIC_CONVEX_URL must be set");
}

if (failures.length > 0) {
  console.error("Authentication configuration errors:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log("PASS: Better Auth environment configuration looks valid.");
