"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldAlert } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DynamicApplicationForm } from "@/features/jobs/components/DynamicApplicationForm";
import {
  useApplyJobQuery,
  useSubmitApplicationMutation,
} from "@/features/jobs/hooks/use-jobs";
import { isApiError } from "@/lib/api/errors";
import { useState } from "react";

export default function ApplyJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const jobId = Number.parseInt(id, 10);
  const applyQuery = useApplyJobQuery(Number.isInteger(jobId) && jobId > 0 ? jobId : null);
  const submitMutation = useSubmitApplicationMutation(jobId);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  const handleSubmit = async (answers: Record<string, unknown>) => {
    setSubmitError(null);
    try {
      await submitMutation.mutateAsync(answers);
      setSubmittedOk(true);
      toast.success("Application submitted");
    } catch (error) {
      if (isApiError(error)) {
        setSubmitError(error.message);
      } else {
        setSubmitError("Could not submit application. Please try again.");
      }
      // Re-fetch apply GET on error to sync window/duplicate state
      void applyQuery.refetch();
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-6">
      <Link
        href={Number.isInteger(jobId) ? `/jobs/${jobId}` : "/jobs"}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to job details</span>
      </Link>

      {applyQuery.isPending ? (
        <CardListSkeleton rows={3} />
      ) : applyQuery.isError ? (
        isApiError(applyQuery.error) && applyQuery.error.status === 403 ? (
          <Card className="border-danger/35">
            <CardHeader>
              <div className="flex items-center gap-2 text-danger">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                <CardTitle>Not eligible for this drive</CardTitle>
              </div>
              <CardDescription>{applyQuery.error.message}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {applyQuery.error.reasons && applyQuery.error.reasons.length > 0 ? (
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-foreground">
                  {applyQuery.error.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : null}
              <Button asChild variant="outline" size="sm">
                <Link href="/jobs">Browse other drives</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ErrorState
            message={
              isApiError(applyQuery.error)
                ? applyQuery.error.message
                : "Could not load application form."
            }
            requestId={isApiError(applyQuery.error) ? applyQuery.error.requestId : undefined}
            onRetry={() => void applyQuery.refetch()}
          />
        )
      ) : (
        <>
          <PageHeader
            title={`${applyQuery.data.companyName} · ${applyQuery.data.jobTitle}`}
            description="Student placement application"
            actions={
              <Badge variant={applyQuery.data.canApply ? "success" : "neutral"}>
                {applyQuery.data.alreadyApplied
                  ? applyQuery.data.applicationStatus ?? "APPLIED"
                  : applyQuery.data.isApplicationOpen
                    ? "Open"
                    : "Closed"}
              </Badge>
            }
          />

          {submittedOk ? (
            <Card className="border-success/35 bg-success-soft/20">
              <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
                <CheckCircle2 className="h-10 w-10 text-success" aria-hidden="true" />
                <h2 className="text-lg font-semibold">Application submitted successfully</h2>
                <p className="text-sm text-muted-foreground">
                  Your answers and authoritative biodata snapshot have been recorded.
                </p>
                <Button asChild variant="outline">
                  <Link href="/jobs">Back to Placement Drives</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="pt-6">
                <DynamicApplicationForm
                  key={`${applyQuery.data.jobId}-${applyQuery.data.alreadyApplied}`}
                  fields={applyQuery.data.applicationFields}
                  canApply={applyQuery.data.canApply}
                  alreadyApplied={applyQuery.data.alreadyApplied}
                  applicationStatus={applyQuery.data.applicationStatus}
                  submitting={submitMutation.isPending}
                  serverError={submitError}
                  onSubmitAnswers={handleSubmit}
                />
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
