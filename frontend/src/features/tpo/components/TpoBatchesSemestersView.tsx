"use client";

import { useState } from "react";
import { CalendarRange, CheckCircle2, Settings2 } from "lucide-react";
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
import {
  useTpoRegistrationBatchesQuery,
  useTpoSaveSemesterSettingMutation,
  useTpoSemestersQuery,
  useTpoToggleRegistrationBatchMutation,
  useTpoUpdateMaxSemestersMutation,
} from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";

export function TpoBatchesSemestersView() {
  const [batchYearInput, setBatchYearInput] = useState("2024");
  const [semBatchFilter, setSemBatchFilter] = useState("2024");
  const [semProgramFilter, setSemProgramFilter] = useState("1");
  const [semNumber, setSemNumber] = useState("6");
  const [semCredits, setSemCredits] = useState("22");
  const [semEnabled, setSemEnabled] = useState(true);
  const [maxSemestersInput, setMaxSemestersInput] = useState("8");

  const batchesQuery = useTpoRegistrationBatchesQuery();
  const toggleBatch = useTpoToggleRegistrationBatchMutation();
  const semestersQuery = useTpoSemestersQuery({
    ...(semBatchFilter.trim() ? { batch_year: Number(semBatchFilter) } : {}),
    ...(semProgramFilter.trim() ? { program_id: Number(semProgramFilter) } : {}),
  });
  const saveSem = useTpoSaveSemesterSettingMutation();
  const updateMaxSem = useTpoUpdateMaxSemestersMutation();

  if (
    (batchesQuery.isError && isApiError(batchesQuery.error) && batchesQuery.error.status === 403) ||
    (semestersQuery.isError &&
      isApiError(semestersQuery.error) &&
      semestersQuery.error.status === 403)
  ) {
    return (
      <div className="space-y-6">
        <PageHeader title="Batches & Semesters" />
        <TpoAccessDenied />
      </div>
    );
  }

  const batches = Array.isArray(batchesQuery.data)
    ? batchesQuery.data
    : (batchesQuery.data?.batches ?? []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Registration Batches & Semesters"
        description="Control student signup windows (2023–2099) and per-batch semester credit weights."
      />

      {/* Registration Batches */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarRange className="size-4 text-primary" aria-hidden="true" />
            Student registration batches
          </CardTitle>
          <CardDescription>
            Open or close self-service signup for admission years starting from 2023.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tpo-batch-yr">Admission year (2023–2099)</Label>
              <Input
                id="tpo-batch-yr"
                inputMode="numeric"
                value={batchYearInput}
                onChange={(e) => setBatchYearInput(e.target.value)}
                className="w-40"
              />
            </div>
            <Button
              type="button"
              loading={toggleBatch.isPending}
              onClick={async () => {
                try {
                  await toggleBatch.mutateAsync({
                    batchYear: Number(batchYearInput),
                    enabled: true,
                  });
                  toast.success(`Batch ${batchYearInput} enabled`);
                } catch (err) {
                  toast.error(isApiError(err) ? err.message : "Failed to enable batch");
                }
              }}
            >
              Enable batch
            </Button>
            <Button
              type="button"
              variant="outline"
              loading={toggleBatch.isPending}
              onClick={async () => {
                try {
                  await toggleBatch.mutateAsync({
                    batchYear: Number(batchYearInput),
                    enabled: false,
                  });
                  toast.success(`Batch ${batchYearInput} closed`);
                } catch (err) {
                  toast.error(isApiError(err) ? err.message : "Failed to close batch");
                }
              }}
            >
              Disable batch
            </Button>
          </div>

          {batchesQuery.isPending ? (
            <CardListSkeleton rows={2} />
          ) : batchesQuery.isError ? (
            <ErrorState
              message="Could not load registration batches."
              onRetry={() => void batchesQuery.refetch()}
            />
          ) : (
            <div className="flex flex-wrap gap-2">
              {batches.map((b) => (
                <Badge key={b.batchYear} variant={b.enabled ? "success" : "neutral"}>
                  {b.batchYear}: {b.enabled ? "Open" : "Closed"}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Semester Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings2 className="size-4 text-primary" aria-hidden="true" />
            Semester credits &amp; entry windows
          </CardTitle>
          <CardDescription>
            Configure open SGPA entry terms and credit weights by admission batch and program ID.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-5">
            <div className="space-y-1.5">
              <Label htmlFor="sem-batch">Batch year</Label>
              <Input
                id="sem-batch"
                inputMode="numeric"
                value={semBatchFilter}
                onChange={(e) => setSemBatchFilter(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sem-prog">Program ID</Label>
              <Input
                id="sem-prog"
                inputMode="numeric"
                value={semProgramFilter}
                onChange={(e) => setSemProgramFilter(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sem-num">Semester #</Label>
              <Input
                id="sem-num"
                inputMode="numeric"
                value={semNumber}
                onChange={(e) => setSemNumber(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sem-cred">Credits</Label>
              <Input
                id="sem-cred"
                inputMode="decimal"
                value={semCredits}
                onChange={(e) => setSemCredits(e.target.value)}
              />
            </div>
            <div className="flex items-end gap-2">
              <label className="flex h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={semEnabled}
                  onChange={(e) => setSemEnabled(e.target.checked)}
                />
                Open
              </label>
              <Button
                type="button"
                loading={saveSem.isPending}
                onClick={async () => {
                  try {
                    const res = await saveSem.mutateAsync({
                      batchYear: Number(semBatchFilter),
                      programId: Number(semProgramFilter),
                      semester: Number(semNumber),
                      credits: semCredits.trim() ? Number(semCredits) : undefined,
                      enabled: semEnabled,
                    });
                    toast.success(
                      res.message || "Semester setting saved",
                      res.academicsUpdated !== undefined
                        ? `${res.academicsUpdated} student record(s) recalculated.`
                        : undefined,
                    );
                  } catch (err) {
                    toast.error(isApiError(err) ? err.message : "Failed to save semester setting");
                  }
                }}
              >
                Save
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-border pt-3">
            <div className="space-y-1.5">
              <Label htmlFor="sem-max">Program max semesters (1–20)</Label>
              <Input
                id="sem-max"
                inputMode="numeric"
                value={maxSemestersInput}
                onChange={(e) => setMaxSemestersInput(e.target.value)}
                className="w-36"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={updateMaxSem.isPending}
              onClick={async () => {
                try {
                  await updateMaxSem.mutateAsync({
                    programId: Number(semProgramFilter),
                    maxSemesters: Number(maxSemestersInput),
                  });
                  toast.success("Program semester limit updated");
                } catch (err) {
                  toast.error(isApiError(err) ? err.message : "Failed to update limit");
                }
              }}
            >
              Update limit
            </Button>
          </div>

          {semestersQuery.data?.settings ? (
            <div className="space-y-2 border-t border-border pt-3">
              {semestersQuery.data.settings.map((s) => (
                <div
                  key={`${s.batchYear}-${s.programId}-${s.semester}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span className="font-medium">
                    Batch {s.batchYear} · Program #{s.programId} · Sem {s.semester} ({s.credits}{" "}
                    credits)
                  </span>
                  <Badge variant={s.enabled ? "success" : "neutral"}>
                    <CheckCircle2 className="mr-1 size-3" aria-hidden="true" />
                    {s.enabled ? "Open" : "Closed"}
                  </Badge>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
