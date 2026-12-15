import { notFound } from "next/navigation";
import { ArchiveErrorBoundary } from "@/components/ArchiveErrorBoundary";
import { OrderEntry } from "@/components/archive/ArchiveEntry";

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

export const metadata = { title: "Chrondle - Order Archive" };
