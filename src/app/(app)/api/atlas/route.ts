import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { ConvexHttpClient } from "convex/browser";
import { getServerSession } from "@/lib/auth/server";
import { bookSchema, mergeBooks, type Book } from "@/lib/atlas";
import { saveBook, type AtlasBucket } from "@/lib/atlasCloud";
import { authenticateConvexClient } from "@/lib/convexAuth";
import { api, requireConvexClient } from "@/lib/convexServer";
import { placementResult } from "@/lib/order/placements";
import type { OrderAttempt, OrderEvent } from "@/types/orderGameState";

type ClassicRow = {
  _id: string;
  puzzleNumber: number;
  targetYear: number;
  events: string[];
  date: string;
  historicalContext?: string;
};
type OrderRow = { _id: string; puzzleNumber: number; events: OrderEvent[]; date: string };
type CurrentPlayer = { _id: string; clerkId?: string } | null;

async function resolveAuthenticatedPlayer(
  requestHeaders: Headers,
): Promise<{ client: ConvexHttpClient; player: CurrentPlayer }> {
  const client = requireConvexClient();
  await authenticateConvexClient(client, requestHeaders);
  const player = (await client.query(api.users.getCurrentUser, {})) as CurrentPlayer;
  return { client, player };
}

async function recover(
  book: Book,
  requestHeaders: Headers,
  preloaded?: { client: ConvexHttpClient; player: CurrentPlayer } | null,
) {
  const { client, player } = preloaded ?? (await resolveAuthenticatedPlayer(requestHeaders));
  if (!player) return book;
  const args = { userId: player._id };
  const [classic, order]: [
    { puzzleId: string }[],
    { puzzleId: string; attempts: OrderAttempt[] }[],
  ] = await Promise.all([
    client.query(api.puzzles.getUserCompletedPuzzles, args),
    client.query(api.orderPlays.getUserCompletedOrderPlays, args),
  ]);
  const finished = new Set(classic.map((p) => p.puzzleId));
  const moves = new Map(order.map((p) => [p.puzzleId, p.attempts]));
  const missing: Book = { editions: [], marks: {} };
  // Join completed IDs on the server. No unplayed rows or arrangements leave it.
  for (const mode of ["Classic", "Order"] as const) {
    const ids = mode === "Classic" ? finished : moves;
    if (!ids.size) continue;
    for (let page = 1; ids.size; page++) {
      const query =
        mode === "Classic"
          ? api.puzzles.getArchivePuzzles
          : api.orderPuzzles.getArchiveOrderPuzzles;
      const { puzzles, totalPages }: { puzzles: (ClassicRow | OrderRow)[]; totalPages: number } =
        await client.query(query, { page, pageSize: 250 });
      for (const p of puzzles) {
        if (!ids.has(p._id) || !p.puzzleNumber) continue;
        const base = { mode, number: p.puzzleNumber, date: p.date, archive: true };
        if ("targetYear" in p) {
          missing.editions.push({
            ...base,
            stories: p.events.map((text) => ({ text, year: p.targetYear })),
            context: p.historicalContext,
          });
        } else {
          const result = placementResult(p.events, moves.get(p._id) ?? []);
          missing.editions.push({
            ...base,
            stories: p.events.map(({ text, year }) => ({ text, year })),
            order: result?.points.length === 5 ? { points: result.points } : undefined,
          });
        }
        ids.delete(p._id);
      }
      if (page >= totalPages) break;
    }
  }
  return mergeBooks(book, bookSchema.parse(missing));
}

const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const session = await getServerSession(request.headers);
  const userId = session?.user.id ?? null;
  if (!userId || request.headers.get("X-Atlas-Owner") !== userId)
    return new Response(null, { status: 401, headers });
  if (
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("origin") !== new URL(request.url).origin
  )
    return new Response(null, { status: 403, headers });
  if (Number(request.headers.get("content-length")) > 12_000_000)
    return new Response(null, { status: 413, headers });
  const parsed = bookSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400, headers });

  const { env } = getCloudflareContext();
  const cfEnv = env as unknown as { ATLAS?: AtlasBucket; ATLAS_KEY_PREFIX?: string };
  const bucket = cfEnv.ATLAS;
  if (!bucket) return new Response(null, { status: 503, headers });
  const keyPrefix = cfEnv.ATLAS_KEY_PREFIX?.trim() || "";

  // Resolve any legacy pre-migration keepsake owner ID (`v1/<legacyId>`) via Convex.
  let resolvedConvex: { client: ConvexHttpClient; player: CurrentPlayer } | null = null;
  let legacyUserId: string | null = null;
  try {
    resolvedConvex = await resolveAuthenticatedPlayer(request.headers);
    const legacy = resolvedConvex.player?.clerkId;
    if (legacy && legacy !== userId) {
      legacyUserId = legacy;
    }
  } catch {
    // Non-fatal for R2 persistence when Convex is momentarily unreachable
  }

  try {
    const book = await saveBook(bucket, userId, parsed.data, legacyUserId, keyPrefix);
    if (new URL(request.url).searchParams.has("history")) {
      try {
        return Response.json(await recover(book, request.headers, resolvedConvex), { headers });
      } catch {
        return Response.json(book, { headers: { ...headers, "X-Atlas-History": "retry" } });
      }
    }
    return Response.json(book, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
