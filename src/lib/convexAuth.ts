import { ConvexHttpClient } from "convex/browser";
import { getServerAuthToken } from "@/lib/auth/server";

/**
 * Authenticates a server-side `ConvexHttpClient` with a short-lived ES256 Better Auth JWT.
 */
export async function authenticateConvexClient(
  client: ConvexHttpClient,
  requestHeaders?: Headers,
): Promise<void> {
  const token = await getServerAuthToken(requestHeaders);
  if (!token) {
    throw new Error("Missing authentication token");
  }
  client.setAuth(token);
}
