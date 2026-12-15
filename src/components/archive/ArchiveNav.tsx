import Link from "next/link";

export function ArchiveNav({
  puzzleNumber,
  last,
  order = false,
}: {
  puzzleNumber: number;
  last?: number;
  order?: boolean;
}) {
  const index = order ? "/archive/order" : "/archive";
  const base = order ? index : "/archive/puzzle";
  return (
    <nav className="archive-nav" aria-label="Archive puzzles">
      <Link href={index}>← {order ? "Order" : "Classic"} archive</Link>
      {puzzleNumber > 1 && <Link href={base + "/" + (puzzleNumber - 1)}>Previous</Link>}
      {last !== undefined && puzzleNumber < last && (
        <Link href={base + "/" + (puzzleNumber + 1)}>Next</Link>
      )}
    </nav>
  );
}
