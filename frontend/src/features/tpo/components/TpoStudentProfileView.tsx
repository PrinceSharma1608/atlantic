"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ShieldCheck, XCircle } from "lucide-react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useTpoCorrectionRequestsQuery,
  useTpoStudentProfileQuery,
  useTpoUpdateStudentProfileMutation,
} from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDecimal } from "@/lib/utils/format";

export function TpoStudentProfileView({
  regNo,
  requestId,
}: {
  regNo: string;
  requestId?: number;
}) {
  const profileQuery = useTpoStudentProfileQuery(regNo);
  const requestsQuery = useTpoCorrectionRequestsQuery({ reg_no: regNo });
  const updateMutation = useTpoUpdateStudentProfileMutation(regNo);

  const activeRequest =
    requestId !== undefined
      ? requestsQuery.data?.requests.find((r) => r.requestId === requestId)
      : requestsQuery.data?.requests.find((r) => r.status === "PENDING");

  const [cgpaVerifiedOverride, setCgpaVerifiedOverride] = useState<boolean | null>(null);
  const [activeBacklogsOverride, setActiveBacklogsOverride] = useState<string | null>(null);
  const [totalBacklogsOverride, setTotalBacklogsOverride] = useState<string | null>(null);
  const [semNumber, setSemNumber] = useState("");
  const [semSgpa, setSemSgpa] = useState("");
  const [verifiedQualIds, setVerifiedQualIds] = useState<number[]>([]);
  const [remark, setRemark] = useState("");

  const cgpaVerified =
    cgpaVerifiedOverride ?? profileQuery.data?.academic?.profileVerified === 1;
  const activeBacklogs =
    activeBacklogsOverride ?? String(profileQuery.data?.academic?.activeBacklogs ?? 0);
  const totalBacklogs =
    totalBacklogsOverride ?? String(profileQuery.data?.academic?.totalBacklogs ?? 0);

  if (profileQuery.isError && isApiError(profileQuery.error) && profileQuery.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Student ${regNo}`} />
        <TpoAccessDenied message={profileQuery.error.message} />
      </div>
    );
  }

  if (profileQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Student ${regNo}`} />
        <CardListSkeleton rows={3} />
      </div>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="space-y-6">
        <PageHeader title={`Student ${regNo}`} />
        <ErrorState
          message="Could not load student profile."
          requestId={isApiError(profileQuery.error) ? profileQuery.error.requestId : undefined}
          onRetry={() => void profileQuery.refetch()}
        />
      </div>
    );
  }

  const profile = profileQuery.data;

  const buildChanges = () => {
    const changes: Record<string, unknown> = {};
    if (activeBacklogs.trim() !== "") {
      changes.active_backlogs = Number(activeBacklogs);
    }
    if (totalBacklogs.trim() !== "") {
      changes.total_backlogs = Number(totalBacklogs);
    }
    if (semNumber.trim() && semSgpa.trim()) {
      changes.semester_results = [{ semester: Number(semNumber), sgpa: Number(semSgpa) }];
    }
    if (verifiedQualIds.length > 0) {
      changes.qualifications = verifiedQualIds.map((id) => ({
        qualification_id: id,
        verified: true,
      }));
    }
    return changes;
  };

  const handleResolve = async () => {
    try {
      await updateMutation.mutateAsync({
        requestId: activeRequest?.requestId,
        status: activeRequest ? "RESOLVED" : undefined,
        changes: buildChanges(),
        cgpaVerified,
        remark: remark.trim() || undefined,
      });
      toast.success("Student profile updated", activeRequest ? "Request marked RESOLVED." : undefined);
    } catch (error) {
      toast.error("Could not update profile", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleReject = async () => {
    if (!remark.trim()) {
      toast.error("A remark is required when rejecting a correction request.");
      return;
    }
    try {
      await updateMutation.mutateAsync({
        requestId: activeRequest?.requestId,
        status: "REJECTED",
        remark: remark.trim(),
      });
      toast.success("Correction request rejected");
    } catch (error) {
      toast.error("Could not reject request", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <div className="space-y-6">
      <Link
        href="/admin/corrections"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span>Back to correction requests</span>
      </Link>

      <PageHeader
        title={`${profile.personal?.name ?? regNo} (${profile.regNo})`}
        description={`${profile.email} · Official CGPA: ${formatDecimal(profile.academic?.cgpa)}`}
        actions={
          <Badge variant={profile.academic?.profileVerified === 1 ? "success" : "warning"}>
            {profile.academic?.profileVerified === 1 ? "Verified" : "Pending verification"}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Current stored profile</CardTitle>
            <CardDescription>Live biodata &amp; semester records in the database</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Name</p>
                <p className="font-medium">{profile.personal?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="font-medium">{profile.personal?.phoneNo ?? "—"}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Official CGPA</p>
                <p className="font-medium tabular-nums">{formatDecimal(profile.academic?.cgpa)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Active / Total Backlogs</p>
                <p className="font-medium tabular-nums">
                  {profile.academic?.activeBacklogs ?? 0} / {profile.academic?.totalBacklogs ?? 0}
                </p>
              </div>
            </div>
            <div className="border-t border-border pt-2">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Semester SGPAs</p>
              <div className="flex flex-wrap gap-2">
                {(profile.academic?.semesterResults ?? []).map((s) => (
                  <Badge key={s.semester} variant="neutral">
                    Sem {s.semester}: {formatDecimal(s.sgpa)}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {activeRequest
                ? `Requested changes (#${activeRequest.requestId})`
                : "No pending correction request"}
            </CardTitle>
            <CardDescription>
              {activeRequest ? activeRequest.reason : "Direct TPO academic verification"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeRequest ? (
              <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                {JSON.stringify(activeRequest.requestedChanges, null, 2)}
              </pre>
            ) : (
              <p className="text-sm text-muted-foreground">
                You can update academic metrics or toggle verification below.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
            TPO edits &amp; verification
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-prof-sem">Semester # (optional)</Label>
              <Input
                id="tpo-prof-sem"
                inputMode="numeric"
                placeholder="e.g. 4"
                value={semNumber}
                onChange={(e) => setSemNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-prof-sgpa">Updated SGPA</Label>
              <Input
                id="tpo-prof-sgpa"
                inputMode="decimal"
                placeholder="e.g. 8.95"
                value={semSgpa}
                onChange={(e) => setSemSgpa(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-prof-act-bl">Active backlogs</Label>
              <Input
                id="tpo-prof-act-bl"
                inputMode="numeric"
                value={activeBacklogs}
                onChange={(e) => setActiveBacklogsOverride(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpo-prof-tot-bl">Total backlogs</Label>
              <Input
                id="tpo-prof-tot-bl"
                inputMode="numeric"
                value={totalBacklogs}
                onChange={(e) => setTotalBacklogsOverride(e.target.value)}
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={cgpaVerified}
              onChange={(e) => setCgpaVerifiedOverride(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <span>Mark official CGPA &amp; academic profile as verified</span>
          </label>

          {profile.qualifications.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Verify student qualifications (requires linked document)
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {profile.qualifications.map((q) => {
                  const alreadyVerified = q.verified === 1;
                  const checked = alreadyVerified || verifiedQualIds.includes(q.qualificationId);
                  return (
                    <label
                      key={q.qualificationId}
                      className="flex items-center gap-2 rounded-md border border-border p-2.5 text-xs"
                    >
                      <input
                        type="checkbox"
                        disabled={alreadyVerified}
                        checked={checked}
                        onChange={(e) => {
                          setVerifiedQualIds((prev) =>
                            e.target.checked
                              ? [...prev, q.qualificationId]
                              : prev.filter((id) => id !== q.qualificationId),
                          );
                        }}
                      />
                      <span>
                        {q.qualificationType} ({q.boardOrUniversity ?? "—"}) ·{" "}
                        {alreadyVerified ? "Verified" : "Unverified"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="tpo-prof-remark">Remark (required for rejection)</Label>
            <Textarea
              id="tpo-prof-remark"
              rows={2}
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="Verified against official grade sheet."
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            {activeRequest ? (
              <Button
                type="button"
                variant="danger"
                loading={updateMutation.isPending}
                onClick={() => void handleReject()}
              >
                <XCircle className="size-4" aria-hidden="true" />
                Reject request
              </Button>
            ) : null}
            <Button
              type="button"
              loading={updateMutation.isPending}
              onClick={() => void handleResolve()}
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {activeRequest ? "Save & mark RESOLVED" : "Save profile"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
