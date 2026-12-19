"use client";

import { useAppAuth } from "@/lib/auth/client";
import { NavbarButton } from "@/components/kit/NavbarButton";
import { GearSix } from "@/components/kit/icons";

interface AdminButtonProps {
  className?: string;
}

/**
 * Conditional navigation to the Admin Dashboard for authenticated admin users.
 */
export function AdminButton({ className }: AdminButtonProps) {
  const { isLoaded, user } = useAppAuth();

  if (!isLoaded || !user?.isAdmin) {
    return null;
  }

  return (
    <NavbarButton
      href="/admin/dashboard"
      title="Admin dashboard"
      aria-label="Open admin dashboard"
      overlayColor="primary"
      className={className}
    >
      <GearSix className="h-5 w-5" />
    </NavbarButton>
  );
}
