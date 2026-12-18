"use client";

import { Award, CheckCircle2 } from "lucide-react";
import { StatCard } from "@/components/data/StatCard";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useMyPlacementsQuery } from "@/features/applications/hooks/use-applications";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import { formatInrToLpa } from "@/lib/utils/format";

export function MyPlacementsView() {
  const query = useMyPlacementsQuery(true);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Confirmed Placements"
        description="Official placement confirmations recorded by the Placement Cell."
      />

      {query.isPending ? (
        <CardListSkeleton rows={2} />
      ) : query.isError ? (
        <ErrorState
          message="Could not load confirmed placements."
          requestId={isApiError(query.error) ? query.error.requestId : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label="Placement status"
              value={query.data.isPlaced ? "Placed" : "Unplaced"}
              icon={CheckCircle2}
              tone={query.data.isPlaced ? "success" : "primary"}
            />
            <StatCard
              label="Confirmed offers"
              value={String(query.data.totalPlacements)}
              icon={Award}
            />
            <StatCard
              label="Highest CTC"
              value={
                query.data.highestCtc !== null
                  ? formatInrToLpa(query.data.highestCtc)
                  : "—"
              }
              icon={Award}
            />
          </div>

          {query.data.placements.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No confirmed placements yet"
              description="Once the Placement Cell confirms a selection, your official offer summary will appear here."
            />
          ) : (
            <div className="space-y-3">
              {query.data.placements.map((p) => (
                <Card key={p.placementId}>
                  <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                    <CardTitle className="text-base">
                      {p.companyName} · {p.jobTitle}
                    </CardTitle>
                    <Badge variant="success">PLACED</Badge>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm text-[var(--fg-muted)]">
                    <p>
                      {p.ctc !== null ? `CTC: ${formatInrToLpa(p.ctc)}` : "CTC: —"}
                      {p.stipend !== null ? ` · Stipend: ₹${p.stipend.toLocaleString("en-IN")}/mo` : ""}
                    </p>
                    <p className="text-xs">Confirmed {formatDate(p.placedAt, true)}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
