"use client";
import { apiFetch } from "@/lib/api/client";
import { API_ROUTES } from "@/lib/api/routes";
import { Flyer } from "@/components/feedback/Flyer";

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
import { Changes, buildChanges, type Edits } from "@/features/corrections/components/Changes";
import { Pick } from "./Controls";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useTpoCorrectionRequestsQuery,
  useTpoStudentProfileQuery,
  useTpoUpdateStudentProfileMutation,
} from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import { formatDecimal } from "@/lib/utils/format";

export function TpoStudentProfileView({ regNo, requestId }: { regNo: string; requestId?: number }) {
  const profileQuery = useTpoStudentProfileQuery(regNo);
  const requestsQuery = useTpoCorrectionRequestsQuery({ reg_no: regNo, request_id: requestId });
  const updateMutation = useTpoUpdateStudentProfileMutation(regNo);

  const activeRequest = requestId
    ? requestsQuery.data?.requests.find((x) => x.requestId === requestId)
    : undefined;
  const [edits, set] = useState<Edits>({});
  const [verify, verification] = useState("");
  const [remark, setRemark] = useState("");
  if (requestId && !activeRequest)
    return (
      <p>
        {requestsQuery.isPending ? (
          <Flyer compact />
        ) : (
          "Request unavailable. Return to corrections and retry."
        )}
      </p>
    );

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
  function previousValue(section: string, row: Record<string, unknown>, key: string) {
    const record =
      section === "personal"
        ? profile?.personal
        : section === "academic"
          ? profile?.academic
          : section === "semesterResults"
            ? profile?.academic?.semesterResults.find((r) => r.semester === row.semester)
            : profile?.qualifications.find((q) => q.qualificationId === row.qualificationId);
    return String((record as Record<string, unknown> | null | undefined)?.[key] ?? "—");
  }

  const handleResolve = async () => {
    try {
      await updateMutation.mutateAsync({
        requestId: activeRequest?.requestId,
        status: activeRequest ? "RESOLVED" : undefined,
        changes: activeRequest?.requestedChanges ?? buildChanges(edits),
        cgpaVerified: verify ? verify === "yes" : undefined,
        remark: remark.trim() || undefined,
      });
      set({});
      verification("");
      setRemark("");
      toast.success(
        "Student profile updated",
        activeRequest ? "Request marked RESOLVED." : undefined,
      );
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
        className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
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
            <CardDescription>Profile and semester results</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-muted-foreground text-xs">Name</p>
                <p className="font-medium">{profile.personal?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Phone</p>
                <p className="font-medium">{profile.personal?.phoneNo ?? "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Effective CGPA</p>
                <p className="font-medium tabular-nums">{formatDecimal(profile.academic?.cgpa)}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Active / Total Backlogs</p>
                <p className="font-medium tabular-nums">
                  {profile.academic?.activeBacklogs ?? "—"} /{" "}
                  {profile.academic?.totalBacklogs ?? "—"}
                </p>
              </div>
            </div>
            <div className="border-border border-t pt-2">
              <p className="text-muted-foreground mb-1.5 text-xs font-semibold">Semester SGPAs</p>
              <p className="text-sm">
                {profile.academic?.degreeName} · {profile.academic?.specialization} ·{" "}
                {profile.academic?.admissionYear}–{profile.academic?.graduationYear}
              </p>
              <p>
                Calculated {profile.academic?.calculatedCgpa ?? "—"} · Official{" "}
                {profile.academic?.officialCgpa ?? "—"}
              </p>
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
                : "Student profile"}
            </CardTitle>
            <CardDescription>
              {activeRequest ? activeRequest.reason : "Direct TPO academic verification"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeRequest ? (
              <div className="space-y-2">
                {Object.entries(activeRequest.requestedChanges).map(([section, values]) => (
                  <div key={section}>
                    <strong>{section}</strong>
                    {(Array.isArray(values) ? values : [values]).map((row, i) => (
                      <div className="bg-primary/5 rounded-lg p-3 text-sm" key={i}>
                        {Object.entries(row ?? {}).map(([key, v]) => (
                          <p key={key}>
                            {key.replace(/([A-Z])/g, " $1")} ·{" "}
                            {key !== "semester" &&
                              key !== "qualificationId" &&
                              activeRequest.status === "PENDING" && (
                                <span className="text-muted-foreground">
                                  {previousValue(section, row, key)} →{" "}
                                </span>
                              )}
                            <strong>{String(v)}</strong>
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                ))}
                <p>
                  {activeRequest.status === "PENDING"
                    ? "Approval applies all listed changes together."
                    : activeRequest.status}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                You can update academic metrics or toggle verification below.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="text-primary size-4" aria-hidden="true" />
            TPO edits &amp; verification
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!activeRequest && (
            <Changes staff edits={edits} set={set} qualifications={profile.qualifications} />
          )}
          <Pick
            label="Academic verification"
            empty="Use standard verification rules"
            value={verify}
            onChange={verification}
            items={[
              ["yes", "Verify CGPA and profile"],
              ["no", "Revoke verification"],
            ]}
          />
          {profile.qualifications.map((q) => (
            <p key={q.qualificationId}>
              {q.qualificationType} · {q.institutionName} · {q.percentage ?? q.cgpa ?? "—"} ·{" "}
              {q.verified ? "Verified" : "Unverified"}
              {q.documents?.map((doc) => (
                <Button
                  key={doc.fileId}
                  type="button"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      const { url } = await apiFetch<{ url: string }>(
                        API_ROUTES.tpo.qualificationEvidence(regNo, q.qualificationId, doc.fileId),
                      );
                      if (!/^https?:\/\//.test(url)) throw Error();
                      window.open(url, "_blank", "noopener,noreferrer");
                    } catch {
                      toast.error("Could not open this qualification document");
                    }
                  }}
                >
                  Open {doc.fileName}
                </Button>
              ))}
            </p>
          ))}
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
                disabled={activeRequest?.status !== "PENDING"}
                loading={updateMutation.isPending}
                onClick={() => void handleReject()}
              >
                <XCircle className="size-4" aria-hidden="true" />
                Reject request
              </Button>
            ) : null}
            <Button
              type="button"
              disabled={
                activeRequest
                  ? activeRequest.status !== "PENDING"
                  : !verify && !Object.keys(edits).length
              }
              loading={updateMutation.isPending}
              onClick={() => void handleResolve()}
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {activeRequest ? "Apply changes and resolve" : "Save profile"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
