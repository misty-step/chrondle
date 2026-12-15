"use client";

import { cn } from "@/lib/utils";
import { UserCircle } from "@/components/kit/icons";

interface AuthSkeletonProps {
  className?: string;
}

export function AuthSkeleton({ className }: AuthSkeletonProps) {
  return (
    <div
      className={cn("flex h-11 w-11 items-center justify-center", className)}
      role="status"
      aria-label="Loading authentication status"
    >
      <UserCircle size={20} aria-hidden="true" className="text-muted-foreground" />
      <span className="sr-only">Loading authentication status</span>
    </div>
  );
}
