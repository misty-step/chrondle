import type { ClassicSessionPayload, OrderSessionPayload } from "./types";

const TOKEN_PREFIX = "chr1";
const DEV_FALLBACK_SECRET = "chrondle-headless-dev-secret-do-not-use-in-prod";

export type HeadlessSessionPayload = ClassicSessionPayload | OrderSessionPayload;

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function resolveSigningSecret(): string {
  const direct =
    process.env.CHRONDLE_HEADLESS_SECRET?.trim() || process.env.BETTER_AUTH_SECRET?.trim();
  if (direct) {
    return direct;
  }
  return DEV_FALLBACK_SECRET;
}

async function getSubtleCrypto(): Promise<SubtleCrypto> {
  if (globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  const nodeCrypto = await import("node:crypto");
  return nodeCrypto.webcrypto.subtle as unknown as SubtleCrypto;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const subtle = await getSubtleCrypto();
  const encoded = new TextEncoder().encode(secret);
  return subtle.importKey("raw", toArrayBuffer(encoded), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

/**
 * Signs a spoiler-free session payload with HMAC-SHA256.
 * Never place puzzle answers (`targetYear` or unplaced event years) in the payload.
 */
export async function signSessionToken(
  payload: HeadlessSessionPayload,
  secretOverride?: string,
): Promise<string> {
  const json = JSON.stringify(payload);
  const encodedPayload = encodeBase64Url(new TextEncoder().encode(json));
  const signingInput = `${TOKEN_PREFIX}.${encodedPayload}`;
  const key = await importHmacKey(secretOverride ?? resolveSigningSecret());
  const subtle = await getSubtleCrypto();
  const signatureBuffer = await subtle.sign(
    "HMAC",
    key,
    toArrayBuffer(new TextEncoder().encode(signingInput)),
  );
  const signature = encodeBase64Url(new Uint8Array(signatureBuffer));
  return `${signingInput}.${signature}`;
}

function isClassicPayload(value: unknown): value is ClassicSessionPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (
    v.v !== 1 ||
    v.mode !== "classic" ||
    (v.variant !== "classic" && v.variant !== "closer") ||
    typeof v.puzzleId !== "string" ||
    !v.puzzleId ||
    typeof v.puzzleNumber !== "number" ||
    !Number.isSafeInteger(v.puzzleNumber) ||
    v.puzzleNumber < 1 ||
    typeof v.date !== "string" ||
    (v.localDate !== undefined && typeof v.localDate !== "string") ||
    (v.maxAttempts !== null &&
      (typeof v.maxAttempts !== "number" ||
        !Number.isSafeInteger(v.maxAttempts) ||
        v.maxAttempts < 1)) ||
    typeof v.cluesRevealed !== "number" ||
    !Number.isSafeInteger(v.cluesRevealed) ||
    v.cluesRevealed < 1 ||
    !Array.isArray(v.guesses) ||
    (v.status !== "in_progress" && v.status !== "won" && v.status !== "lost") ||
    typeof v.startedAt !== "number" ||
    (v.completedAt !== null && typeof v.completedAt !== "number")
  ) {
    return false;
  }
  return v.guesses.every(
    (item) =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).year === "number" &&
      Number.isSafeInteger((item as Record<string, unknown>).year) &&
      (item as Record<string, unknown>).year !== 0 &&
      typeof (item as Record<string, unknown>).cluesUsed === "number" &&
      Number.isSafeInteger((item as Record<string, unknown>).cluesUsed) &&
      typeof (item as Record<string, unknown>).at === "number",
  );
}

function isOrderPayload(value: unknown): value is OrderSessionPayload {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (
    v.v !== 1 ||
    v.mode !== "order" ||
    typeof v.puzzleId !== "string" ||
    !v.puzzleId ||
    typeof v.puzzleNumber !== "number" ||
    !Number.isSafeInteger(v.puzzleNumber) ||
    v.puzzleNumber < 1 ||
    typeof v.date !== "string" ||
    (v.localDate !== undefined && typeof v.localDate !== "string") ||
    !Array.isArray(v.moves) ||
    (v.status !== "in_progress" && v.status !== "completed") ||
    typeof v.startedAt !== "number" ||
    (v.completedAt !== null && typeof v.completedAt !== "number")
  ) {
    return false;
  }
  return v.moves.every(
    (item, idx) =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as Record<string, unknown>).slot === "number" &&
      Number.isSafeInteger((item as Record<string, unknown>).slot) &&
      ((item as Record<string, unknown>).slot as number) >= 0 &&
      ((item as Record<string, unknown>).slot as number) <= idx + 1 &&
      typeof (item as Record<string, unknown>).timestamp === "number",
  );
}

export async function verifySessionToken<M extends "classic" | "order">(
  token: string | null | undefined,
  expectedMode: M,
  secretOverride?: string,
): Promise<(M extends "classic" ? ClassicSessionPayload : OrderSessionPayload) | null> {
  if (!token || typeof token !== "string") {
    return null;
  }
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) {
    return null;
  }
  const [, encodedPayload, encodedSignature] = parts;
  const signatureBytes = decodeBase64Url(encodedSignature);
  const payloadBytes = decodeBase64Url(encodedPayload);
  if (!signatureBytes || !payloadBytes) {
    return null;
  }

  const key = await importHmacKey(secretOverride ?? resolveSigningSecret());
  const signingInput = `${TOKEN_PREFIX}.${encodedPayload}`;
  const subtle = await getSubtleCrypto();
  const valid = await subtle.verify(
    "HMAC",
    key,
    toArrayBuffer(signatureBytes),
    toArrayBuffer(new TextEncoder().encode(signingInput)),
  );
  if (!valid) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    return null;
  }

  if (expectedMode === "classic") {
    return isClassicPayload(parsed)
      ? (parsed as M extends "classic" ? ClassicSessionPayload : OrderSessionPayload)
      : null;
  }

  return isOrderPayload(parsed)
    ? (parsed as M extends "classic" ? ClassicSessionPayload : OrderSessionPayload)
    : null;
}
