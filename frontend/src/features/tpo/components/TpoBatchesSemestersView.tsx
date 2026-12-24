"use client";
import { Pick } from "./Controls";
import { useTpoProgramOptionsQuery, useTpoSemesterOptionsQuery } from "../hooks/use-tpo-admin";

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
  const [batchYearInput, setBatchYearInput] = useState("");
  const [semBatchFilter, setSemBatchFilter] = useState("");
  const [semProgramFilter, setSemProgramFilter] = useState("");
  const [semNumber, setSemNumber] = useState("");
  const [semCredits, setSemCredits] = useState("");
  const [semEnabled, setSemEnabled] = useState(true);
  const [maxSemestersInput, setMaxSemestersInput] = useState("");
  const [search, findProgram] = useState("");
  const [degree, setDegree] = useState("");
  const [mode, setMode] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  function clearProgram() {
    setSemProgramFilter("");
    setSemBatchFilter("");
    setSemNumber("");
    setMaxSemestersInput("");
    setSemCredits("");
  }
  const programs = useTpoProgramOptionsQuery({
    search: search || undefined,
    degree_id: Number(degree) || undefined,
    mode: mode || undefined,
    include_inactive: includeInactive,
  });
  const meta = useTpoSemesterOptionsQuery(
    Number(semProgramFilter) || null,
    Number(semBatchFilter) || null,
  ).data;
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
            <CalendarRange className="text-primary size-4" aria-hidden="true" />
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
            <Settings2 className="text-primary size-4" aria-hidden="true" />
            Semester credits &amp; entry windows
          </CardTitle>
          <CardDescription>
            Configure open SGPA entry terms and credit weights by admission batch and program ID.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Pick
              label="Degree"
              empty="All degrees"
              items={programs.data?.degrees.map((d) => [d.degreeId, d.degreeName]) ?? []}
              value={degree}
              onChange={(v) => {
                setDegree(v);
                clearProgram();
              }}
            />
            <Pick
              label="Study mode"
              empty="All modes"
              items={programs.data?.modes.map((m) => [m, m]) ?? []}
              value={mode}
              onChange={(v) => {
                setMode(v);
                clearProgram();
              }}
            />
            <label className="self-center text-sm">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
              />{" "}
              Show inactive programs
            </label>
          </div>
          {includeInactive && programs.data?.programs.some((p) => !p.isActive) && (
            <p className="text-sm">
              Inactive (read only) ·{" "}
              {programs.data.programs
                .filter((p) => !p.isActive)
                .map((p) => p.label)
                .join(", ")}
            </p>
          )}
          <Input
            placeholder="Find a program by degree, course, specialization or mode"
            aria-label="Search programs"
            value={search}
            onChange={(e) => {
              findProgram(e.target.value);
              setSemProgramFilter("");
              setSemBatchFilter("");
              setSemNumber("");
              setMaxSemestersInput("");
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Pick
              label="Program"
              value={semProgramFilter}
              items={
                programs.data?.programs
                  .filter((p) => p.isActive)
                  .map((x) => [x.programId, x.label]) ?? []
              }
              onChange={(v) => {
                setSemProgramFilter(v);
                setSemBatchFilter("");
                setSemNumber("");
                setMaxSemestersInput("");
              }}
            />
            <Pick
              label="Admission batch"
              value={semBatchFilter}
              items={meta?.batches.map((y) => [y, String(y)]) ?? []}
              onChange={(v) => {
                setSemBatchFilter(v);
                setSemNumber("");
              }}
            />
            <Pick
              label="Semester"
              value={semNumber}
              items={
                meta?.semesters.map((x) => [
                  x.semester,
                  x.label +
                    " · " +
                    (!x.configured ? "Unconfigured" : x.enabled ? "Open" : "Closed"),
                ]) ?? []
              }
              onChange={(v) => {
                setSemNumber(v);
                const item = meta?.semesters.find((x) => x.semester === Number(v));
                setSemCredits(String(item?.credits ?? ""));
                setSemEnabled(item?.enabled ?? false);
              }}
            />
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
                disabled={!semNumber || !semCredits}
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

          <div className="border-border flex flex-wrap items-end gap-3 border-t pt-3">
            <div className="space-y-1.5">
              <Label htmlFor="sem-max">Program max semesters (1–20)</Label>
              <Input
                id="sem-max"
                inputMode="numeric"
                value={maxSemestersInput || meta?.maxSemesters || ""}
                onChange={(e) => setMaxSemestersInput(e.target.value)}
                className="w-36"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={!maxSemestersInput || !semProgramFilter}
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
            <div className="border-border space-y-2 border-t pt-3">
              {semestersQuery.data.settings.map((s) => (
                <div
                  key={`${s.batchYear}-${s.programId}-${s.semester}`}
                  className="border-border flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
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
