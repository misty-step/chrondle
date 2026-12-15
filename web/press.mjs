// Private scheduled Worker. No fetch handler and no credential on either game Worker.
import { editionKey } from "../src/lib/storyArt.ts";
const model = "gemini-nano-banana-3";
const endpoint = "https://generativelanguage.googleapis.com/v1beta/";
const day = 86400000;
const iso = (time) => new Date(time).toISOString().slice(0, 10);
const limit = 11; // Estimated USD per calendar month of puzzle dates.
const reserve = 0.04;
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
async function sha(data) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export function prompt(story) {
  return `Wide landscape illustration for an illustrated history game. Depict this historical moment through one specific gesture, artifact or place: ${story}
Original richly carved woodcut on warm uncoated cream paper, deep petrol and indigo shadows, dark pine, ochre, a single vivid vermilion accent. Bold, elegant solid silhouettes and tactile directional hatching. Storytelling like a midcentury travel print. Full bleed, wide cinematic 21:9 view. Keep the identifying subject in the middle third, face or object wholly inside the central horizontal band. Historically appropriate architecture and dress. Suggest conflict through landscape, movement or aftermath only. No graphic injury, no legible writing, no numerals, captions, maps with labels, lettering, frames or margins.`;
}

async function query(env, path, args) {
  const result = await fetch(new URL("/api/query", env.LIBRARY_ORIGIN), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, args: [args] }),
    signal: AbortSignal.timeout(12000),
  });
  assert(result.ok, "Calendar unavailable");
  const data = await result.json();
  assert(data.status === "success", "Calendar query failed");
  return data.value;
}

export async function plan(env, date, cards) {
  const args = { page: 1, pageSize: 1, maxDate: date };
  const [classic, order] = await Promise.all([
    query(env, "puzzles:getArchivePuzzles", args),
    query(env, "orderPuzzles:getArchiveOrderPuzzles", args),
  ]);
  const a = classic.puzzles[0],
    b = order.puzzles[0];
  if (a?.date !== date || b?.date !== date) return null;
  assert(a.events.length === 6 && b.events.length === 6, "Unexpected puzzle size");
  const rows = await query(env, "events:getYearEvents", { year: a.targetYear });
  const catalog = new Map(rows.map((row) => [row.event, row._id]));
  const events = [
    ...a.events.map((story) => ({ story, id: catalog.get(story), year: a.targetYear })),
    ...b.events.map((e) => ({ story: e.text, id: e.id, year: e.year })),
  ];
  const prints = new Set(cards.map((c) => c.print));
  const texts = new Set(cards.map((c) => editionKey(c.year, c.story)));
  const queue = [];
  for (const { story, id, year } of events) {
    assert(
      typeof id === "string" &&
        id &&
        Number.isSafeInteger(year) &&
        year &&
        typeof story === "string" &&
        story.trim() &&
        story.length <= 600,
      "Unresolved daily event",
    );
    const print = (await sha(new TextEncoder().encode(id))).slice(0, 20);
    const key = editionKey(year, story);
    if (prints.has(print) || texts.has(key)) continue;
    queue.push({ date, year, story, print });
    prints.add(print);
    texts.add(key);
  }
  return queue;
}

async function google(env, path, payload) {
  const r = await fetch(endpoint + path, {
    method: payload ? "POST" : "GET",
    headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(55000),
  });
  assert(r.ok, "Gemini Batch HTTP " + r.status);
  return r.json();
}

export function estimate(u) {
  const image =
    u.candidatesTokensDetails
      ?.filter((t) => t.modality === "IMAGE")
      .reduce((n, t) => n + t.tokenCount, 0) || 1120;
  return (
    (image * 15 +
      (u.promptTokenCount || 0) * 0.75 +
      ((u.thoughtsTokenCount || 0) + Math.max(0, (u.candidatesTokenCount || 0) - image)) * 3.75) /
    1e6
  );
}

async function publish(store, card, response) {
  const parts = response?.candidates?.[0]?.content?.parts ?? [];
  const images = parts.filter((p) => !p.thought && p.inlineData);
  if (images.length !== 1 || images[0].inlineData.mimeType !== "image/jpeg") return null;
  const binary = atob(images[0].inlineData.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (
    bytes.length < 5000 ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes.at(-2) !== 255 ||
    bytes.at(-1) !== 217
  )
    return null;
  const digest = await sha(bytes);
  const key = "art/" + card.print;
  const onlyIf = new Headers({ "If-None-Match": "*" });
  const put = await store.put(key, bytes, {
    onlyIf,
    customMetadata: { digest },
    httpMetadata: { contentType: "image/jpeg" },
  });
  if (!put)
    assert((await store.head(key))?.customMetadata?.digest === digest, "Existing print differs");
  const lookup = "lookup/" + editionKey(card.year, card.story);
  if (!(await store.put(lookup, card.print, { onlyIf })))
    assert((await (await store.get(lookup)).text()) === card.print, "Existing lookup differs");
  return digest;
}

// Compare-and-swap before every paid call. A lost response leaves a named
// reservation for reconciliation, never an automatic duplicate submission.
export async function tick(env, now) {
  const store = env.PRINTS;
  const file = await store.get("state.json");
  assert(file && env.GEMINI_API_KEY, "Press not provisioned");
  const s = await file.json();
  assert(s.version === 1 && s.cards.length >= 1, "Invalid press state");
  const save = async () => {
    const saved = await store.put("state.json", JSON.stringify(s), {
      onlyIf: { etagMatches: file.etag },
    });
    assert(saved, "Concurrent update");
    return saved;
  };
  if (s.job) {
    const { name, events, label } = s.job;
    assert(/^batches\/[A-Za-z0-9_-]+$/.test(name), "Check unmatched reservation " + label);
    const result = await google(env, name);
    if (!result.done) return "pending";
    const rows = result.response?.inlinedResponses?.inlinedResponses ?? [];
    const receipts = [];
    for (const card of events) {
      const row = rows.find((r) => r.metadata?.key === card.print);
      const digest = await publish(store, card, row?.response);
      const usage = row?.response?.usageMetadata;
      const cost = usage ? estimate(usage) : reserve;
      if (digest) s.cards.push(card);
      receipts.push({ print: card.print, digest, cost, usage });
    }
    const spent = receipts.reduce((n, r) => n + r.cost, 0);
    const receipt = { model, name, label, spent, receipts };
    await store.put("ledger/" + label + ".json", JSON.stringify(receipt), {
      onlyIf: new Headers({ "If-None-Match": "*" }),
    });
    s.spent += spent;
    s.job = null;
    await save();
    assert(
      receipts.every((r) => r.digest),
      "Incomplete batch, see ledger " + label,
    );
    return "published";
  }
  if (!s.queue.length) {
    const tomorrow = iso(now + day);
    if (tomorrow <= s.date) return "current";
    const date = s.date < iso(now) ? iso(now) : tomorrow;
    const queue = await plan(env, date, s.cards);
    if (!queue) return "awaiting puzzles";
    if (s.date.slice(0, 7) !== date.slice(0, 7)) s.spent = 0;
    s.date = date;
    s.queue = queue;
    if (!queue.length) {
      await save();
      return "reused";
    }
  }
  // Small inline groups keep the base64 response within the Worker heap.
  const capacity = Math.floor((limit - s.spent) / reserve);
  if (capacity < 1) {
    s.queue = [];
    await save();
    return "budget reached";
  }
  const events = s.queue.splice(0, Math.min(3, capacity));
  const label = "chrondle-" + s.date + "-" + events[0].print;
  s.job = { label, events, reserved: events.length * reserve };
  const locked = await save();
  const requests = events.map((c) => ({
    request: {
      contents: [{ parts: [{ text: prompt(c.story) }] }],
      generation_config: { responseModalities: ["TEXT", "IMAGE"] },
    },
    metadata: { key: c.print },
  }));
  const job = await google(env, "models/" + model + ":batchGenerateContent", {
    batch: { display_name: label, input_config: { requests: { requests } } },
  });
  assert(/^batches\/[A-Za-z0-9_-]+$/.test(job.name), "Missing batch name");
  s.job.name = job.name;
  assert(
    await store.put("state.json", JSON.stringify(s), { onlyIf: { etagMatches: locked.etag } }),
    "Check accepted job " + label,
  );
  return "submitted";
}

const press = {
  async scheduled(event, env) {
    if (env.GEMINI_API_KEY) await tick(env, event.scheduledTime);
  },
};
export default press;
