import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
import { notFound } from "next/navigation";
import { getConvexClient } from "@/lib/convexServer";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";
import { ClassicEntry } from "@/components/archive/ArchiveEntry";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> },
  parent: ResolvingMetadata,
) {
  const number = Number((await params).id);
  if (!Number.isSafeInteger(number) || number < 1) notFound();
  return pageMetadata(
    parent,
    `/archive/puzzle/${number}`,
    `Classic #${number} · Chrondle`,
    "Guess the year from the historical clues in this Classic edition.",
  );
}

export default async function ArchiveClassicPuzzlePage(props: PageProps) {
  const params = await props.params;
  const puzzleNumber = Number(params.id);

  // Only validate that the ID is a valid number format
  // Puzzle existence is validated client-side
  if (!Number.isSafeInteger(puzzleNumber) || puzzleNumber < 1) {
    notFound();
  }

  const client = getConvexClient();
  if (!client) {
    notFound();
  }

  return (
    <ArchiveErrorBoundary>
      <ClassicEntry puzzleNumber={puzzleNumber} />
    </ArchiveErrorBoundary>
  );
}
