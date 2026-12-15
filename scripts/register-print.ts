/**
 * Register a reviewed Nano Banana 3 original in a checkout. No remote writes.
 * bun scripts/register-print.ts <event.json> <receipt.json> <image>
 * Event is a single {id,year,story} record from the shared library.
 * Receipt is the successful row of the studio ledger. Never put a key here.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import sharp from "sharp";
import { editionKey } from "../src/lib/storyArt";

const [eventPath, receiptPath, originalPath] = process.argv.slice(2);
const event = JSON.parse(readFileSync(eventPath, "utf8"));
const receipt = JSON.parse(readFileSync(receiptPath, "utf8"));
const original = readFileSync(originalPath);
const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
assert(
  typeof event.id === "string" &&
    event.id &&
    Number.isSafeInteger(event.year) &&
    event.year &&
    event.story?.trim(),
);
const id = sha(event.id).slice(0, 20);
assert(
  receipt.status === "ok" &&
    receipt.model === "google/gemini-nano-banana-3" &&
    receipt.mode === "batch",
);
assert.equal(receipt.key, id);
assert.equal(receipt.sha256, sha(original));
const entry = editionKey(event.year, event.story);
const path = "src/lib/prints.json";
const index: Record<string, string> = JSON.parse(readFileSync(path, "utf8"));
assert(!index[entry] || index[entry] === id, "Another event already owns this dated text");
const asset = "public/events/" + id + ".webp";
const webp = await sharp(original).webp({ quality: 88 }).toBuffer();
mkdirSync("public/events", { recursive: true });
if (existsSync(asset))
  assert.equal(sha(readFileSync(asset)), sha(webp), "Refusing to replace an existing print");
else writeFileSync(asset, webp, { flag: "wx" });
index[entry] = id;
const sorted = Object.fromEntries(Object.entries(index).sort());
const tmp = path + "." + process.pid;
writeFileSync(tmp, JSON.stringify(sorted, null, 2) + "\n", { flag: "wx" });
renameSync(tmp, path);
console.log(JSON.stringify({ asset, bytes: webp.length, sha256: sha(webp) }));
