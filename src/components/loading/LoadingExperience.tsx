import Link from "next/link";
import { Wordmark } from "@/components/Wordmark";
import type { LoadingProps } from "./loadingTokens";

export function LoadingExperience({
  message,
  subMessage,
  intent = "generic",
  stage,
  inline,
}: LoadingProps) {
  const page = (
    <div
      className={`opening-page ${intent === "order" ? "order" : intent === "table" ? "together" : "classic"}`}
      role="status"
      data-stage={stage}
    >
      <span className="print" aria-hidden="true" />
      <div>
        <p>{message}</p>
        {subMessage && <small>{subMessage}</small>}
        <span className="opening-rule" aria-hidden="true" />
      </div>
    </div>
  );

  if (inline) return page;

  return (
    <>
      <header className="mastbar">
        <Link href="/?all=1" className="wordmark" aria-label="Chrondle">
          <Wordmark />
        </Link>
        {intent !== "generic" && <span className="imprint">{intent}</span>}
      </header>
      <main className="edition">{page}</main>
    </>
  );
}
