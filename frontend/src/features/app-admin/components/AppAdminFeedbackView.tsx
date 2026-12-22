"use client";

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAppAdminFeedbackInboxQuery } from "@/features/app-admin/hooks/use-app-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";

export function AppAdminFeedbackView({ initialType = "" }: { initialType?: string }) {
  const [typeFilter, setTypeFilter] = useState(initialType);
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);

  const query = useAppAdminFeedbackInboxQuery({
    ...(typeFilter ? { type: typeFilter } : {}),
    ...(roleFilter ? { reporter_role: roleFilter } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    limit: 25,
    offset,
  });

  if (query.isError && isApiError(query.error) && query.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Feedback Inbox" />
        <TpoAccessDenied message="Only staff_role=Admin accounts can access the feedback inbox." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Feedback & Issues Inbox"
        description={
          query.data
            ? `Total: ${query.data.counts.total} · Issues: ${query.data.counts.issues} · Feedback: ${query.data.counts.feedback}`
            : "Review issues and feedback submitted by students and staff."
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Filters</CardTitle>
          <CardDescription>Changing any filter resets pagination to page 1.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setOffset(0);
            }}
            className="h-11 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="">All types</option>
            <option value="ISSUE">Issues only</option>
            <option value="FEEDBACK">Feedback only</option>
          </select>

          <select
            aria-label="Filter by sender role"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setOffset(0);
            }}
            className="h-11 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          >
            <option value="">All roles</option>
            <option value="student">Student</option>
            <option value="TPO">TPO</option>
            <option value="HoD">HOD</option>
          </select>

          <Input
            placeholder="Search text or sender ID…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOffset(0);
            }}
          />
        </CardContent>
      </Card>

      {query.isPending ? (
        <CardListSkeleton rows={3} />
      ) : query.isError ? (
        <ErrorState
          message="Could not load feedback inbox."
          requestId={isApiError(query.error) ? query.error.requestId : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : (query.data?.results.length ?? 0) === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No matching submissions"
          description="Try clearing your filters."
        />
      ) : (
        <div className="space-y-3">
          {query.data!.results.map((item) => (
            <Card key={item.feedbackId}>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={item.type === "ISSUE" ? "danger" : "info"}>{item.type}</Badge>
                    <span className="font-semibold">
                      #{item.feedbackId} · {item.title}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {item.reporterRole} ({item.reporterId}) · {formatDate(item.createdAt, true)}
                  </span>
                </div>
                <p className="text-sm text-foreground">{item.message}</p>
                {item.page ? (
                  <p className="font-mono text-xs text-muted-foreground">Page: {item.page}</p>
                ) : null}
              </CardContent>
            </Card>
          ))}

          <div className="flex justify-between pt-2">
            <Button
              variant="secondary"
              disabled={offset === 0}
              onClick={() => setOffset((prev) => Math.max(0, prev - 25))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={!query.data?.hasMore}
              onClick={() => setOffset((prev) => prev + 25)}
            >
              Next page
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
