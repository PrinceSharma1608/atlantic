"use client";

import { useState } from "react";
import { Briefcase, Bell, CheckCircle2, FileText, Inbox, Moon, Sparkles, Sun } from "lucide-react";
import { motion } from "framer-motion";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { staggerContainer } from "@/components/motion/variants";
import { useTheme } from "@/components/providers/theme-provider";
import { StatCard } from "@/components/data/StatCard";
import { ResponsiveTable, type ResponsiveColumn } from "@/components/data/ResponsiveTable";
import { FilterBar } from "@/components/data/FilterBar";
import { Pagination } from "@/components/data/Pagination";
import { StatusBadge, type KnownStatus } from "@/components/domain/StatusBadge";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton, StatCardSkeleton, TableSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpInput } from "@/components/ui/OtpInput";
import { PasswordField } from "@/components/ui/PasswordField";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import { Stepper } from "@/components/ui/Stepper";

interface DemoRow {
  id: number;
  company: string;
  role: string;
  ctc: string;
  status: KnownStatus;
}

const DEMO_ROWS: DemoRow[] = [
  { id: 1, company: "Acme Systems", role: "SDE Intern", ctc: "₹12.5 LPA", status: "open" },
  { id: 2, company: "AtlanticLabs", role: "Product Engineer", ctc: "₹16.0 LPA", status: "shortlisted" },
  { id: 3, company: "Northstar AI", role: "ML Intern", ctc: "₹18.0 LPA", status: "in_process" },
  { id: 4, company: "Vertex Cloud", role: "Backend Engineer", ctc: "₹14.0 LPA", status: "closed" },
];

const DEMO_COLUMNS: ResponsiveColumn<DemoRow>[] = [
  { key: "company", header: "Company", sortable: true, cell: (r) => <span className="font-semibold">{r.company}</span> },
  { key: "role", header: "Role", cell: (r) => r.role },
  { key: "ctc", header: "Compensation", cell: (r) => <span className="tabular-nums">{r.ctc}</span> },
  { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
];

const ALL_STATUSES: KnownStatus[] = [
  "open",
  "upcoming",
  "closed",
  "shortlisted",
  "applied",
  "in_process",
  "selected",
  "rejected",
  "withdrawn",
];

/** Development-only showcase verifying all Phase 0 components across states and themes. */
export function DevComponentsShowcase() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [password, setPassword] = useState("Demo@12345");
  const [otp, setOtp] = useState("4829103");
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState(1);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const filteredRows = DEMO_ROWS.filter((row) => {
    const matchesSearch =
      !search ||
      row.company.toLowerCase().includes(search.toLowerCase()) ||
      row.role.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || row.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const sortedRows = [...filteredRows].sort((a, b) =>
    sortDir === "asc" ? a.company.localeCompare(b.company) : b.company.localeCompare(a.company),
  );

  return (
    <AppShell userName="Prince Sharma" unreadCount={5}>
      <PageHeader
        title="Component Gallery"
        description="Phase 0 design system, responsive primitives, and all four UI states."
        actions={
          <Button type="button" variant="secondary" onClick={toggleTheme}>
            {resolvedTheme === "dark" ? (
              <>
                <Sun className="h-4 w-4" aria-hidden="true" />
                <span>Light mode</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" aria-hidden="true" />
                <span>Dark mode</span>
              </>
            )}
          </Button>
        }
      />

      <div className="space-y-8">
        <section aria-labelledby="stats-heading">
          <h2 id="stats-heading" className="mb-3 text-base font-semibold text-foreground">
            Stat Cards (4-up desktop / 2×2 mobile)
          </h2>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
          >
            <StatCard label="Active Drives" value={12} icon={Briefcase} hint="4 closing soon" href="/dev/components" tone="primary" />
            <StatCard label="Applications" value={6} icon={FileText} hint="2 shortlisted" tone="info" />
            <StatCard label="Unread Alerts" value={5} icon={Bell} hint="Updated just now" tone="warning" />
            <StatCard label="Profile Complete" value="85%" icon={CheckCircle2} hint="1 item remaining" tone="success" />
          </motion.div>
        </section>

        <section aria-labelledby="badges-heading">
          <Card>
            <CardHeader>
              <CardTitle id="badges-heading">Buttons & Status Vocabulary</CardTitle>
              <CardDescription>
                Every status badge pairs semantic color with an icon and text label.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={() => toast.success("Resume uploaded", "Set as primary resume.")}>
                  Primary + Toast
                </Button>
                <Button type="button" variant="secondary" onClick={() => setDialogOpen(true)}>
                  Open ResponsiveDialog
                </Button>
                <Button type="button" variant="outline" onClick={() => setConfirmOpen(true)}>
                  Open ConfirmDialog
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  onClick={() =>
                    toast.error("Request failed", {
                      description: "Simulated server failure for verification.",
                      requestId: "req_9f2a1c",
                    })
                  }
                >
                  Trigger Error Toast
                </Button>
                <Button type="button" loading>
                  Saving
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALL_STATUSES.map((status) => (
                  <StatusBadge key={status} status={status} />
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <section aria-labelledby="table-heading" className="space-y-3">
          <h2 id="table-heading" className="text-base font-semibold text-foreground">
            FilterBar, ResponsiveTable & Pagination
          </h2>
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search company or role..."
            activeFilterCount={statusFilter !== "all" ? 1 : 0}
            onClearFilters={() => {
              setSearch("");
              setStatusFilter("all");
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {["all", "open", "shortlisted", "in_process", "closed"].map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  size="sm"
                  variant={statusFilter === opt ? "primary" : "secondary"}
                  onClick={() => setStatusFilter(opt)}
                >
                  {opt === "all" ? "All statuses" : opt.replace("_", " ")}
                </Button>
              ))}
            </div>
          </FilterBar>

          <ResponsiveTable
            columns={DEMO_COLUMNS}
            data={sortedRows}
            keyExtractor={(r) => r.id}
            sortKey="company"
            sortDirection={sortDir}
            onSortChange={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
            caption="Sample placement drives"
            emptyState={
              <EmptyState
                icon={Inbox}
                title="No matching drives"
                description="Try clearing your filters to see all placement drives."
                action={{
                  label: "Reset filters",
                  onClick: () => {
                    setSearch("");
                    setStatusFilter("all");
                  },
                }}
              />
            }
          />

          <Pagination page={page} totalCount={48} pageSize={20} onPageChange={setPage} />
        </section>

        <section aria-labelledby="forms-heading" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle id="forms-heading">Auth & Upload Primitives</CardTitle>
              <CardDescription>
                Accessible labels above inputs, numeric OTP boxes, and PDF dropzone.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="demo-email">MUJ Email</Label>
                <Input
                  id="demo-email"
                  type="email"
                  defaultValue="demo.2400000001@muj.manipal.edu"
                  placeholder="name.24XXXXXXXX@muj.manipal.edu"
                />
              </div>
              <PasswordField
                id="demo-password"
                label="New password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                showStrength
                hint="Minimum 10 characters with uppercase, lowercase, and a number."
              />
              <div className="space-y-1.5">
                <Label htmlFor="demo-otp">Verification code</Label>
                <OtpInput id="demo-otp" value={otp} onChange={setOtp} />
              </div>
              <FileDropzone file={file} onFileChange={setFile} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stepper & Feedback States</CardTitle>
              <CardDescription>
                Loading skeletons, empty state with action, and error state with request ref.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-3">
                <Stepper
                  currentStep={step}
                  steps={[
                    { id: "personal", title: "Personal details", description: "Contact info" },
                    { id: "links", title: "Profiles & links", description: "GitHub, LinkedIn" },
                    { id: "resume", title: "Resume upload", description: "PDF up to 2 MB" },
                  ]}
                />
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={step <= 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={step >= 2}
                    onClick={() => setStep((s) => Math.min(2, s + 1))}
                  >
                    Next step
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <StatCardSkeleton />
                <StatCardSkeleton />
              </div>
              <CardListSkeleton rows={2} />
              <TableSkeleton rows={2} cols={3} />
              <EmptyState
                icon={Sparkles}
                title="No offers yet"
                description="Eligible placement drives will appear in your Jobs feed."
                action={{ label: "Browse drives", onClick: () => toast.info("Navigating to Jobs") }}
              />
              <ErrorState
                message="Could not fetch placement drives from the server."
                requestId="req_demo_4042"
                onRetry={() => toast.info("Retrying request...")}
              />
            </CardContent>
          </Card>
        </section>
      </div>

      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Apply to Acme Systems"
        description="Centered dialog on desktop, bottom sheet on mobile."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDialogOpen(false);
                toast.success("Application submitted");
              }}
            >
              Submit application
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Your primary resume will be attached with an idempotency key so double-taps cannot create
          duplicate applications.
        </p>
      </ResponsiveDialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Withdraw application?"
        description="You can re-apply only while the drive remains open."
        confirmLabel="Withdraw"
        variant="danger"
        onConfirm={() => {
          setConfirmOpen(false);
          toast.warning("Application withdrawn");
        }}
      />
    </AppShell>
  );
}
