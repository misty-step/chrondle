export interface LoadingProps {
  message: string;
  subMessage?: string;
  intent?: "order" | "classic" | "table" | "generic";
  stage?: "fetching" | "hydrating" | "loading_puzzle";
  /** The surrounding game already provides its own mastbar and main landmark. */
  inline?: boolean;
}
