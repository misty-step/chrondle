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

// UTC-12 still plays yesterday until noon UTC. UTC+14 starts tomorrow at
// 10:00 UTC. Commission ahead, but never revisit a date after it leaves play.
export function editions(now) {
  return [...(new Date(now).getUTCHours() < 12 ? [iso(now - day)] : []), iso(now), iso(now + day)];
}

export async function reconcile(env, now, s) {
  const queue = [];
  const held = [];
  let awaiting = false;
  const dates = editions(now);
  const byPrint = new Map(s.cards.map((c) => [c.print, c]));
  const byText = new Map(s.cards.map((c) => [editionKey(c.year, c.story), c]));
  const pendingIds = new Set(),
    pendingKeys = new Set();
  for (const date of dates) {
    const pending = await plan(env, date, []);
    if (!pending) {
      awaiting = true;
      continue;
    }
    for (const card of pending) {
      const key = editionKey(card.year, card.story);
      const saved = byPrint.get(card.print) ?? byText.get(key);
      if (saved) {
        // Restore missing or newly worded lookups from immutable originals.
        // A missing original needs operator review, never another paid call.
        const lookup = "lookup/" + key;
        const link = await env.PRINTS.get(lookup);
        if (!link && (await env.PRINTS.head("art/" + saved.print))) {
          await env.PRINTS.put(lookup, saved.print, {
            onlyIf: new Headers({ "If-None-Match": "*" }),
          });
        } else if (!link || (await link.text()) !== saved.print) held.push(card);
        continue;
      }
      if (pendingIds.has(card.print) || pendingKeys.has(key)) continue;
      pendingIds.add(card.print);
      pendingKeys.add(key);
      // Missing/filtered rows have already incurred a charge. Do not retry
      // automatically, even if the same event appears in a later edition.
      if (
        s.failed?.some(
          (f) =>
            f.print === card.print ||
            editionKey(f.year, f.story) === editionKey(card.year, card.story),
        )
      ) {
        held.push(card);
        continue;
      }
      queue.push(card);
    }
  }
  s.queue = queue;
  s.date = dates.at(-1);
  return { awaiting, held };
}

function month(s, date) {
  const key = date.slice(0, 7);
  return s.months[key] ?? 0;
}

// Compare-and-swap before every paid call. A lost response leaves a named
// reservation for reconciliation, never an automatic duplicate submission.
export async function tick(env, now) {
  const store = env.PRINTS;
  const file = await store.get("state.json");
  assert(file && env.GEMINI_API_KEY, "Press not provisioned");
  const s = await file.json();
  const previous = JSON.stringify(s);
  assert(s.version === 1 && s.cards.length >= 1, "Invalid press state");
  // Migrate the previous single counter before moving the planning cursor.
  // Adjacent calendar months can both be in play during a single tick.
  s.months ??= { [s.date.slice(0, 7)]: s.spent };
  const save = async () => {
    s.spent = month(s, s.date);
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
    const key = events[0].date.slice(0, 7);
    s.months[key] = month(s, events[0].date) + spent;
    const failed = events.filter((_, i) => !receipts[i].digest);
    if (failed.length) (s.failed ??= []).push(...failed);
    else s.lastPublication = { label, at: now };
    s.job = null;
    await save();
    assert(
      receipts.every((r) => r.digest),
      "Incomplete batch, see ledger " + label,
    );
    return "published";
  }
  const { awaiting, held } = await reconcile(env, now, s);
  // Never combine two months into one reservation. An exhausted month
  // must not prevent a different live month from receiving its own prints.
  const capacity = (date) => Math.floor((limit - month(s, date) + 1e-9) / reserve);
  const start = s.queue.findIndex((c) => capacity(c.date) > 0);
  if (start < 0) {
    if (JSON.stringify(s) !== previous) await save();
    if (s.queue.length) return "budget reached";
    if (held.length) return "incomplete";
    return awaiting ? "awaiting puzzles" : "current";
  }
  const date = s.queue[start].date;
  const count = s.queue.slice(start).filter((c) => c.date === date).length;
  const events = s.queue.splice(start, Math.min(3, capacity(date), count));
  // No new paid request if a previous publication or receipt is unindexed.
  for (const card of events) {
    const lookup = "lookup/" + editionKey(card.year, card.story);
    assert(
      !(await store.head("art/" + card.print)) && !(await store.head(lookup)),
      "Unindexed print",
    );
  }
  const label = "chrondle-" + date + "-" + events[0].print;
  assert(!(await store.head("ledger/" + label + ".json")), "Unreconciled receipt");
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
    const at = event.scheduledTime;
    let status = env.GEMINI_API_KEY ? "failed" : "unconfigured";
    try {
      status = await tick(env, at);
    } finally {
      // Emit only bounded status values. Never expose provider messages,
      // job IDs, story text, spend, or keys through the public health route.
      await env.PRINTS.put("heartbeat.json", JSON.stringify({ at, status }));
    }
  },
};
export default press;
