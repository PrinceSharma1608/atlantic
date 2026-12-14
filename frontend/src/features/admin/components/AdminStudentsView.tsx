"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Eye, ShieldAlert, Users } from "lucide-react";
import { FilterBar } from "@/components/data/FilterBar";
import { Pagination } from "@/components/data/Pagination";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/data/ResponsiveTable";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  useAdminStudentsQuery,
  useFlagStudentMutation,
} from "@/features/admin/hooks/use-admin";
import { useDebounce } from "@/hooks/use-debounce";
import { isApiError } from "@/lib/api/errors";
import { PAGE_SIZE, SEARCH_DEBOUNCE_MS } from "@/lib/config/constants";
import { formatDate } from "@/lib/utils/date";
import type { AdminStudentItem } from "@/types/domain";

/** F4.3 Server-paginated, searchable TPO student directory with verification status and flag drawer. */
export function AdminStudentsView() {
  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Student Directory" description="Search and verify student profiles" />
        <ComingSoonState
          title="Student directory is coming soon"
          description="The placement cell student directory will open here once admin backend endpoints launch."
        />
      </div>
    );
  }
  return <AdminStudentsViewInner />;
}

function AdminStudentsViewInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const urlQ = searchParams.get("q") ?? "";
  const urlVerified = searchParams.get("profile_verified");
  const urlFlagged = searchParams.get("flagged");
  const urlPage = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);

  const [searchInput, setSearchInput] = useState(urlQ);
  const debouncedSearch = useDebounce(searchInput, SEARCH_DEBOUNCE_MS);
  const [selectedStudent, setSelectedStudent] = useState<AdminStudentItem | null>(null);
  const [flagChecked, setFlagChecked] = useState(false);
  const [flagComment, setFlagComment] = useState("");

  const profileVerifiedFilter: "all" | "verified" | "unverified" =
    urlVerified === "verified" || urlVerified === "true"
      ? "verified"
      : urlVerified === "unverified" || urlVerified === "false"
        ? "unverified"
        : "all";
  const flaggedFilter: "all" | "flagged" =
    urlFlagged === "flagged" || urlFlagged === "true" ? "flagged" : "all";

  const studentsQuery = useAdminStudentsQuery({
    q: debouncedSearch.trim(),
    profileVerified: profileVerifiedFilter,
    flagged: flaggedFilter,
    page: urlPage,
    pageSize: PAGE_SIZE,
  });

  const flagMutation = useFlagStudentMutation();

  const updateUrlParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (!v || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const handleOpenInspect = (student: AdminStudentItem) => {
    setSelectedStudent(student);
    setFlagChecked(student.flag.isFlagged);
    setFlagComment(student.flag.comment);
  };

  const handleSaveFlag = async () => {
    if (!selectedStudent) return;
    try {
      const updated = await flagMutation.mutateAsync({
        regNo: selectedStudent.regNo,
        isFlagged: flagChecked,
        comment: flagComment,
      });
      setSelectedStudent(updated);
      toast.success(
        updated.flag.isFlagged
          ? `Flagged ${updated.regNo}`
          : `Cleared flag for ${updated.regNo}`,
      );
      setSelectedStudent(null);
    } catch (error) {
      toast.error("Could not update student flag", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const activeFilterCount =
    (profileVerifiedFilter !== "all" ? 1 : 0) + (flaggedFilter !== "all" ? 1 : 0);

  const columns: ResponsiveColumn<AdminStudentItem>[] = [
    {
      key: "student",
      header: "Student & reg_no",
      cell: (row) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">{row.fullName}</span>
            <span className="font-mono text-xs text-muted-foreground">{row.regNo}</span>
          </div>
          <p className="truncate text-xs text-muted-foreground">{row.mujEmail}</p>
        </div>
      ),
    },
    {
      key: "program",
      header: "Program",
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">
            {row.degree.code} · {row.specialization}
          </p>
          <p className="text-muted-foreground tabular-nums">Batch {row.graduationYear}</p>
        </div>
      ),
    },
    {
      key: "academics",
      header: "CGPA & Backlogs",
      cell: (row) => (
        <div className="text-xs tabular-nums">
          <p className="font-semibold text-foreground">
            CGPA {row.cgpa !== null ? row.cgpa.toFixed(2) : "—"}
          </p>
          <p className="text-muted-foreground">
            Active {row.activeBacklogs} · Total {row.totalBacklogs}
          </p>
        </div>
      ),
    },
    {
      key: "verified",
      header: "Profile verification",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            status={row.profileVerified ? "verified" : "pending"}
            label={row.profileVerified ? "Verified" : "Pending"}
          />
          {row.flag.isFlagged ? <StatusBadge status="flagged" label="Flagged" /> : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      mobileLabel: null,
      cell: (row) => (
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              handleOpenInspect(row);
            }}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inspect</span>
          </Button>
        </div>
      ),
    },
  ];

  const rows = studentsQuery.data?.results ?? [];
  const totalCount = studentsQuery.data?.count ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Student Directory"
        description={
          studentsQuery.data
            ? `${totalCount} ${totalCount === 1 ? "student" : "students"} matching current filters.`
            : "Search and verify student academic profiles."
        }
      />

      <FilterBar
        searchValue={searchInput}
        onSearchChange={(val) => {
          setSearchInput(val);
          updateUrlParams({ q: val.trim() || null, page: "1" });
        }}
        searchPlaceholder="Search reg_no, name, email, branch..."
        activeFilterCount={activeFilterCount}
        onClearFilters={() => {
          setSearchInput("");
          router.replace(pathname, { scroll: false });
        }}
      >
        <select
          aria-label="Filter by profile verification"
          value={profileVerifiedFilter}
          onChange={(e) =>
            updateUrlParams({
              profile_verified: e.target.value === "all" ? null : e.target.value,
              page: "1",
            })
          }
          className="min-h-11 rounded-sm border border-border bg-surface px-3 text-sm text-foreground md:min-h-10"
        >
          <option value="all">All verification states</option>
          <option value="verified">Verified only</option>
          <option value="unverified">Pending verification</option>
        </select>

        <select
          aria-label="Filter by flag status"
          value={flaggedFilter}
          onChange={(e) =>
            updateUrlParams({
              flagged: e.target.value === "all" ? null : e.target.value,
              page: "1",
            })
          }
          className="min-h-11 rounded-sm border border-border bg-surface px-3 text-sm text-foreground md:min-h-10"
        >
          <option value="all">All flag states</option>
          <option value="flagged">Flagged only</option>
        </select>
      </FilterBar>

      {studentsQuery.isError ? (
        <ErrorState
          title="Could not load student directory"
          message={
            isApiError(studentsQuery.error)
              ? studentsQuery.error.message
              : "Please try refreshing the student list."
          }
          requestId={isApiError(studentsQuery.error) ? studentsQuery.error.requestId : undefined}
          onRetry={() => void studentsQuery.refetch()}
        />
      ) : (
        <>
          <ResponsiveTable
            columns={columns}
            data={rows}
            keyExtractor={(row) => row.regNo}
            loading={studentsQuery.isPending}
            onRowClick={handleOpenInspect}
            caption="Placement student directory"
            emptyState={
              <EmptyState
                icon={Users}
                title="No students match your filters"
                description="Try clearing search keywords or verification filters."
                action={{
                  label: "Reset filters",
                  onClick: () => {
                    setSearchInput("");
                    router.replace(pathname, { scroll: false });
                  },
                }}
              />
            }
          />

          <Pagination
            page={urlPage}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={(nextPage) => updateUrlParams({ page: String(nextPage) })}
          />
        </>
      )}

      <ResponsiveDialog
        open={Boolean(selectedStudent)}
        onOpenChange={(open) => {
          if (!open && !flagMutation.isPending) {
            setSelectedStudent(null);
          }
        }}
        title={
          selectedStudent
            ? `${selectedStudent.fullName} (${selectedStudent.regNo})`
            : "Student record"
        }
        description={
          selectedStudent
            ? `${selectedStudent.degree.name} · ${selectedStudent.specialization} · Batch ${selectedStudent.graduationYear}`
            : undefined
        }
        maxWidthClassName="md:max-w-xl"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={flagMutation.isPending}
              onClick={() => setSelectedStudent(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              loading={flagMutation.isPending}
              onClick={() => void handleSaveFlag()}
            >
              Save flag status
            </Button>
          </>
        }
      >
        {selectedStudent ? (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-muted/40 p-3">
              <div className="flex items-center gap-2">
                {selectedStudent.profileVerified ? (
                  <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
                )}
                <span className="font-medium text-foreground">
                  {selectedStudent.profileVerified
                    ? `Profile verified${
                        selectedStudent.verifiedAt
                          ? ` on ${formatDate(selectedStudent.verifiedAt)}`
                          : ""
                      }`
                    : "Pending Placement Cell verification"}
                </span>
              </div>
              <Badge variant={selectedStudent.lateralEntry ? "info" : "neutral"}>
                {selectedStudent.lateralEntry ? "Lateral entry" : "Regular entry"}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-sm border border-border p-2.5">
                <p className="text-xs text-muted-foreground">CGPA</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {selectedStudent.cgpa !== null ? selectedStudent.cgpa.toFixed(2) : "—"}
                </p>
              </div>
              <div className="rounded-sm border border-border p-2.5">
                <p className="text-xs text-muted-foreground">Active backlogs</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {selectedStudent.activeBacklogs}
                </p>
              </div>
              <div className="rounded-sm border border-border p-2.5">
                <p className="text-xs text-muted-foreground">Total backlogs</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {selectedStudent.totalBacklogs}
                </p>
              </div>
              <div className="rounded-sm border border-border p-2.5">
                <p className="text-xs text-muted-foreground">Gap years</p>
                <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                  {selectedStudent.educationGapYears}
                </p>
              </div>
            </div>

            {selectedStudent.semesters.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Semester SGPA
                </p>
                <div className="flex flex-wrap gap-2">
                  {selectedStudent.semesters.map((s) => (
                    <Badge key={s.semester} variant="neutral">
                      Sem {s.semester}: {s.sgpa > 0 ? s.sgpa.toFixed(2) : "—"}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedStudent.qualifications.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Prior Qualifications
                </p>
                <div className="space-y-2">
                  {selectedStudent.qualifications.map((q) => (
                    <div
                      key={q.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border p-2.5"
                    >
                      <div>
                        <p className="font-medium text-foreground uppercase">
                          {q.type} · {q.board}
                        </p>
                        <p className="text-xs text-muted-foreground">{q.institution}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground tabular-nums">
                          {q.percentage !== null
                            ? `${q.percentage}%`
                            : q.cgpa !== null
                              ? `${q.cgpa}/${q.scale ?? 10}`
                              : "—"}
                        </span>
                        <StatusBadge
                          status={q.verified ? "verified" : "pending"}
                          label={q.verified ? "Verified" : "Unverified"}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-3 rounded-sm border border-border bg-surface-muted/40 p-3.5">
              <div className="flex items-center gap-2 font-semibold text-foreground">
                <ShieldAlert className="h-4 w-4 text-warning" aria-hidden="true" />
                <span>TPO Flag Controls</span>
              </div>

              <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={flagChecked}
                  onChange={(e) => setFlagChecked(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Flag this student record for placement review</span>
              </label>

              <div className="space-y-1.5">
                <Label htmlFor="admin-flag-comment">Review comment</Label>
                <textarea
                  id="admin-flag-comment"
                  rows={3}
                  value={flagComment}
                  onChange={(e) => setFlagComment(e.target.value)}
                  placeholder="Optional reason or pending document note..."
                  className="flex w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          </div>
        ) : null}
      </ResponsiveDialog>
    </div>
  );
}
