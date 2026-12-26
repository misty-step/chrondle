import Link from "next/link";
import { CaretLeft, CaretRight } from "@/components/kit/icons/ssr";
import { Button } from "@/components/ui/button";

interface Props {
  path: "/archive" | "/archive/order";
  currentPage: number;
  totalPages: number;
}

export function ArchivePagination({ path, currentPage, totalPages }: Props) {
  if (totalPages <= 1) return null;
  function control(step: -1 | 1) {
    const page = currentPage + step;
    const label = step === -1 ? "Previous page" : "Next page";
    const Icon = step === -1 ? CaretLeft : CaretRight;
    const icon = <Icon aria-hidden="true" className="h-4 w-4" />;
    const disabled = page < 1 || page > totalPages;
    return (
      <Button
        variant="outline"
        size="icon"
        className="rounded-full sm:h-8 sm:w-8"
        aria-label={label}
        disabled={disabled || undefined}
        asChild={!disabled}
      >
        {disabled ? icon : <Link href={path + "?page=" + page}>{icon}</Link>}
      </Button>
    );
  }
  return (
    <nav aria-label="Archive pages" className="mt-8 flex items-center justify-center gap-2">
      {control(-1)}
      <span className="text-muted-foreground px-2 font-mono text-sm tabular-nums sm:px-4">
        Page {currentPage} of {totalPages}
      </span>
      {control(1)}
    </nav>
  );
}
