import type { Metadata } from "next";
import { invitation } from "@/lib/site";
import { notFound } from "next/navigation";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";
import { OrderEntry } from "@/components/archive/ArchiveEntry";

interface PageProps {
  params: Promise<{ puzzleNumber: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return invitation("Order", Number((await params).puzzleNumber));
}

export default async function ArchiveOrderPuzzlePage({ params }: PageProps) {
  const puzzleNumber = Number((await params).puzzleNumber);
  if (!Number.isSafeInteger(puzzleNumber) || puzzleNumber < 1) notFound();
  return (
    <ArchiveErrorBoundary>
      <OrderEntry puzzleNumber={puzzleNumber} />
    </ArchiveErrorBoundary>
  );
}
