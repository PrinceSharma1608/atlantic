"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { authFetch, onUnauthorized } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";

/**
 * Listens for 401 session-expiry signals from `apiFetch` and prompts the user
 * to re-authenticate while preserving their current return URL.
 */
export function SessionExpiredDialog() {
  const [open, setOpen] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    return onUnauthorized(() => {
      setOpen(true);
    });
  }, []);

  const handleRelogin = async () => {
    if (redirecting) return;
    setRedirecting(true);
    try {
      await authFetch("/logout", { method: "POST" });
    } catch {
      // Cookie clearing is best-effort if the server already cleared it.
    }
    setOpen(false);
    queryClient.clear();
    const qs = searchParams.toString();
    const returnUrl = qs ? `${pathname}?${qs}` : pathname;
    const nextParam =
      returnUrl && returnUrl !== "/login" ? `&next=${encodeURIComponent(returnUrl)}` : "";
    router.replace(`/login?reason=expired${nextParam}`);
    router.refresh();
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) void handleRelogin();
      }}
      title="Session expired"
      description="For your security, you've been signed out. Log in again to pick up where you left off."
      maxWidthClassName="md:max-w-md"
      footer={
        <Button type="button" loading={redirecting} onClick={() => void handleRelogin()}>
          Log in again
        </Button>
      }
    >
      <p className="text-sm text-muted-foreground">
        Your current page will reopen automatically after you sign back in.
      </p>
    </ResponsiveDialog>
  );
}
