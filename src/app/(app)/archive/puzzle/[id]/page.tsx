import type { Metadata } from "next";
import { invitation } from "@/lib/site";
import { notFound } from "next/navigation";
import { getConvexClient } from "@/lib/convexServer";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";
import { ClassicEntry } from "@/components/archive/ArchiveEntry";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return invitation("Classic", Number((await params).id));
}

export default async function ArchiveClassicPuzzlePage(props: PageProps) {
  const params = await props.params;
  const puzzleNumber = Number(params.id);

  // Only validate that the ID is a valid number format
  // Puzzle existence is validated client-side
  if (!Number.isInteger(puzzleNumber) || puzzleNumber < 1) {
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
