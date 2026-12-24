"use client";
import { Pages } from "@/features/corrections/components/Changes";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, FileCheck2 } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTpoCorrectionRequestsQuery } from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";

export function TpoCorrectionsView() {
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [regNoFilter, setRegNoFilter] = useState("");

  const [offset, page] = useState(0);
  const query = useTpoCorrectionRequestsQuery({
    offset,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(regNoFilter.trim() ? { reg_no: regNoFilter.trim() } : {}),
  });

  if (query.isError && isApiError(query.error) && query.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Correction Requests" />
        <TpoAccessDenied message={query.error.message} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Correction Requests"
        description="Review student biodata correction requests and verify academic profiles."
      />

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileCheck2 className="text-primary size-4" aria-hidden="true" />
            Requests ({query.data?.count ?? 0})
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <Input
              placeholder="Filter reg no…"
              value={regNoFilter}
              onChange={(e) => (page(0), setRegNoFilter(e.target.value))}
              className="w-40"
            />
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => (page(0), setStatusFilter(e.target.value))}
              className="h-10 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
            >
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="RESOLVED">Resolved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {query.isPending ? (
            <CardListSkeleton rows={3} />
          ) : query.isError ? (
            <ErrorState
              message="Could not load correction requests."
              requestId={isApiError(query.error) ? query.error.requestId : undefined}
              onRetry={() => void query.refetch()}
            />
          ) : (query.data?.requests.length ?? 0) === 0 ? (
            <EmptyState
              icon={FileCheck2}
              title="No matching correction requests"
              description="Try clearing the status or registration number filter."
            />
          ) : (
            <div className="space-y-3">
              {query.data!.requests.map((req) => (
                <div
                  key={req.requestId}
                  className="border-border flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        #{req.requestId} · {req.regNo}
                      </span>
                      <Badge
                        variant={
                          req.status === "RESOLVED"
                            ? "success"
                            : req.status === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-foreground text-sm">{req.reason}</p>
                    <p className="text-muted-foreground text-xs">
                      Submitted {formatDate(req.createdAt, true)}
                    </p>
                  </div>
                  <Button size="sm" asChild>
                    <Link href={`/admin/students/${req.regNo}?requestId=${req.requestId}`}>
                      Review &amp; resolve
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Pages count={query.data?.count ?? 0} offset={offset} set={page} />
    </div>
  );
}
