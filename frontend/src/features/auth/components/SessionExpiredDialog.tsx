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
        title="Session expired"
        description="Log in again to continue."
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
        <p className="text-muted-foreground text-sm">
          Any text you typed on this page is still intact behind this window. Choose{" "}
          <span className="text-foreground font-semibold">Review page first</span> to copy unsaved
          notes, or <span className="text-foreground font-semibold">Log in again</span> to return
          right back here.
        </p>
      </ResponsiveDialog>

      {expiredDismissed && !open ? (
        <div
          role="status"
          className="border-warning/45 bg-surface shadow-elevated fixed right-4 bottom-20 z-40 flex items-center gap-3 rounded-md border px-4 py-2.5 text-xs md:bottom-6"
        >
          <Clock className="text-warning h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="text-foreground font-medium">Session expired. Copy any edits, then</span>
          <Button
            type="button"
            size="sm"
            loading={redirecting}
            onClick={() => void handleRelogin()}
          >
            Log in again
          </Button>
        </div>
      ) : null}
    </>
  );
}
