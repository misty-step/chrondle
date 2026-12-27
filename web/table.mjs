import { DurableObject } from "cloudflare:workers";
import { parseRoomCode, roomCodeFromBytes } from "../vendor/parlor/core.ts";
import { library } from "../src/table/events.ts";
import { apply, view, lifetime, TableError } from "../src/table/game.ts";

const answer = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Route only POSTs from the game, never a guest token in a URL. */
async function tableRequest(request, env) {
  if (request.method !== "POST") return answer({ error: "Use the game to join this table." }, 405);
  const mime = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (mime !== "application/json") return answer({ error: "Use JSON." }, 415);
  // Bound the decoded request even when HTTP/2 omits Content-Length.
  const bytes = new Uint8Array(1024);
  let size = 0;
  let input;
  try {
    if (request.body) {
      for await (const part of request.body) {
        if (size + part.byteLength > bytes.length)
          return answer({ error: "Request too large." }, 413);
        bytes.set(part, size);
        size += part.byteLength;
      }
    }
    input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
  } catch {
    return answer({ error: "Invalid request." }, 400);
  }
  if (!input || typeof input.action !== "string") return answer({ error: "Invalid action." }, 400);
  const tables = env.CHRONDLE_TABLE;
  for (let i = 0; i < 8; i++) {
    const code =
      input.action === "create"
        ? roomCodeFromBytes(crypto.getRandomValues(new Uint8Array(4)))
        : parseRoomCode(input.code);
    if (!code.ok) return answer({ error: "Enter the four characters on the host’s phone." }, 400);
    const result = await tables.getByName(code.value).play(code.value, input);
    if (!result.error) return answer(result);
    if (result.error !== "Code taken.") return answer(result, 409);
  }
  return answer({ error: "No free codes. Try again." }, 503);
}

export class ChrondleTable extends DurableObject {
  async play(code, input) {
    // Fetch outside the storage transaction. apply() rechecks host, cycle and
    // phase inside it. Never let the client nominate cards or change a deal.
    let cards;
    if (input.action === "start" || input.action === "invite") {
      const prior = await this.ctx.storage.get("room");
      const firstDeal = prior?.phase === "lobby" && !prior.deck.length;
      const needsCards =
        input.action === "invite"
          ? firstDeal
          : prior?.host === input.token && (firstDeal || prior?.phase === "finished");
      if (needsCards) {
        try {
          cards = await library(this.env, Date.now());
        } catch {
          return { error: "The library is unavailable. Your table is saved. Try again." };
        }
      }
    }
    return this.ctx.storage.transaction(async (tx) => {
      const prior = await tx.get("room");
      const now = Date.now();
      try {
        const room = apply(prior, code, input, now, cards);
        if (input.action === "create") await tx.setAlarm(room.created + lifetime);
        const projected = view(room, input.token, now);
        await tx.put("room", room);
        return projected;
      } catch (e) {
        if (e instanceof TableError) return { error: e.message };
        throw e;
      }
    });
  }

  async alarm() {
    await this.ctx.storage.transaction(async (tx) => {
      const room = await tx.get("room");
      if (room && room.created + lifetime <= Date.now()) await tx.delete("room");
      else if (room) await tx.setAlarm(room.created + lifetime);
    });
  }
}

async function readPrint(request, env) {
  const path = new URL(request.url).pathname;
  if (path === "/api/prints/status" && request.method === "GET") {
    const item = await env.PRINTS.get("heartbeat.json");
    if (!item) return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    const { at, status } = await item.json();
    return Response.json({ at, status }, { headers: { "Cache-Control": "no-store" } });
  }
  const match = /^\/api\/prints\/([a-f0-9]{16}|[a-f0-9]{20})$/.exec(path);
  if (!match || request.method !== "GET") return new Response(null, { status: 404 });
  const id = match[1];
  const lookup = id.length === 16;
  // Forward just this condition so a metadata-only R2 hit always means 304.
  const tag = request.headers.get("If-None-Match");
  const item = await env.PRINTS.get(
    (lookup ? "lookup/" : "art/") + id,
    tag ? { onlyIf: new Headers({ "If-None-Match": tag }) } : undefined,
  );
  if (!item)
    return new Response(null, {
      status: lookup ? 204 : 404,
      headers: { "Cache-Control": "no-store" },
    });
  const headers = {
    ETag: item.httpEtag,
    "Cache-Control": "public, max-age=31536000, immutable",
  };
  if (!("body" in item)) return new Response(null, { status: 304, headers });
  return new Response(item.body, {
    headers: {
      "Content-Type": lookup ? "text/plain" : "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
}

const service = {
  fetch(request, env) {
    return new URL(request.url).pathname === "/api/table"
      ? tableRequest(request, env)
      : readPrint(request, env);
  },
};
export default service;
