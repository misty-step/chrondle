"use client";

import { LoadingExperience } from "./loading/LoadingExperience";
import type { LoadingProps } from "./loading/loadingTokens";
import { useDelayedRender } from "./loading/useDelayedRender";

// Continue the server-rendered page through hydration unless a caller requests a delay.
export function LoadingScreen({ delayMs = 0, ...props }: LoadingProps & { delayMs?: number }) {
  const ready = useDelayedRender(delayMs);
  return ready ? <LoadingExperience {...props} /> : null;
}
