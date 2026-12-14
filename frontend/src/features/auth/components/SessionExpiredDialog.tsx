"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { authFetch, onUnauthorized } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";

/**
 * Listens for 401 session-expiry signals from `apiFetch`.
 * Explains the 1-hour access token policy, allows reviewing/copying unsaved form edits
 * behind the modal so work isn't lost, and preserves the return URL.
 */
export function SessionExpiredDialog() {
  const [open, setOpen] = useState(false);
  const [expiredDismissed, setExpiredDismissed] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    return onUnauthorized(() => {
      setOpen(true);
      setExpiredDismissed(false);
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
    setExpiredDismissed(false);
    queryClient.clear();
    const qs = searchParams.toString();
    const returnUrl = qs ? `${pathname}?${qs}` : pathname;
    const nextParam =
      returnUrl && returnUrl !== "/login" ? `&next=${encodeURIComponent(returnUrl)}` : "";
    router.replace(`/login?reason=expired${nextParam}`);
    router.refresh();
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setOpen(false);
            setExpiredDismissed(true);
          }
        }}
        title="Your 1-hour session has ended"
        description="For your security, MUJ ATLANTIC sessions expire after 1 hour without automatic background renewal."
        maxWidthClassName="md:max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={redirecting}
              onClick={() => {
                setOpen(false);
                setExpiredDismissed(true);
              }}
            >
              Review page first
            </Button>
            <Button type="button" loading={redirecting} onClick={() => void handleRelogin()}>
              Log in again
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Any text you typed on this page is still intact behind this window. Choose{" "}
          <span className="font-semibold text-foreground">Review page first</span> to copy unsaved
          notes, or <span className="font-semibold text-foreground">Log in again</span> to return
          right back here.
        </p>
      </ResponsiveDialog>

      {expiredDismissed && !open ? (
        <div
          role="status"
          className="fixed right-4 bottom-20 z-40 flex items-center gap-3 rounded-md border border-warning/45 bg-surface px-4 py-2.5 text-xs shadow-elevated md:bottom-6"
        >
          <Clock className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="font-medium text-foreground">Session expired. Copy any edits, then</span>
          <Button type="button" size="sm" loading={redirecting} onClick={() => void handleRelogin()}>
            Log in again
          </Button>
        </div>
      ) : null}
    </>
  );
}
