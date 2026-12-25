import type { ResolvingMetadata } from "next";
import { pageMetadata } from "@/lib/site";
import { notFound } from "next/navigation";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";
import { OrderEntry } from "@/components/archive/ArchiveEntry";

export async function generateMetadata(
  { params }: { params: Promise<{ puzzleNumber: string }> },
  parent: ResolvingMetadata,
) {
  const number = Number((await params).puzzleNumber);
  if (!Number.isSafeInteger(number) || number < 1) notFound();
  return pageMetadata(
    parent,
    `/archive/order/${number}`,
    `Order #${number} · Chrondle`,
    "Place five historical events on the timeline in this Order edition.",
  );
}

export default async function ArchiveOrderPuzzlePage({
  params,
}: {
  params: Promise<{ puzzleNumber: string }>;
}) {
  const puzzleNumber = Number((await params).puzzleNumber);
  if (!Number.isSafeInteger(puzzleNumber) || puzzleNumber < 1) notFound();
  return (
    <ArchiveErrorBoundary>
      <OrderEntry puzzleNumber={puzzleNumber} />
    </ArchiveErrorBoundary>
  );
}
