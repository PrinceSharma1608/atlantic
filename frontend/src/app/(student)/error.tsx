"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function StudentRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <div className="max-w-md rounded-lg border border-danger/30 bg-surface p-7 shadow-card">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-pill bg-danger-soft text-danger-soft-foreground">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-lg font-bold text-foreground">Could not load this page</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Please try again or return to your placement home.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">Ref: {error.digest}</p>
        ) : null}
        <div className="mt-5 flex justify-center gap-2">
          <Button type="button" onClick={reset}>
            Try again
          </Button>
          <Button asChild variant="secondary">
            <Link href="/home">Home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
