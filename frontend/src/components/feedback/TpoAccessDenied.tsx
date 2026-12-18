"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface TpoAccessDeniedProps {
  message?: string;
}

/** Explicit 403 Access Denied screen for non-admin TPO accounts; never triggers session expiry. */
export function TpoAccessDenied({
  message = "Your account does not have TPO Admin permissions to access this module.",
}: TpoAccessDeniedProps) {
  return (
    <Card className="border-danger/30 bg-danger-soft/15">
      <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-danger-soft text-danger-soft-foreground">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h2 className="text-lg font-semibold text-foreground">Access Denied (403)</h2>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        <Button variant="secondary" asChild>
          <Link href="/admin/dashboard">Back to TPO Dashboard</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
