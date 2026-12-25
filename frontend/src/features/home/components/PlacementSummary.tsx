import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils/date";
import { formatInrToLpa, formatStipend } from "@/lib/utils/format";
import type { StudentDashboardV2 } from "@/types/domain";

type Props = { data: StudentDashboardV2 };
const statuses = {
  applied: "Applied",
  shortlisted: "Shortlisted",
  selected: "Selected",
  placed: "Placed",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  offerDeclined: "Offer declined",
};

export function PlacementSummary({ data }: Props) {
  const { studentOverview: s, jobStatistics: jobs, applicationStatistics: apps } = data;
  const cards = [
    ["Open jobs", jobs?.totalOpenJobs, "/jobs"],
    ["Eligible jobs", s.eligibleJobs, "/jobs"],
    ["Applications", s.totalApplications, "/applications"],
    ["Active applications", s.activeApplications, "/applications"],
    ["Confirmed offers", s.confirmedOffers, "/placements"],
  ] as const;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, value, href]) => (
          <Link
            key={label}
            href={href}
            className="border-border bg-surface hover:border-primary/60 rounded-xl border px-4 py-3"
          >
            <span className="text-muted-foreground block text-xs">{label}</span>
            <strong className="text-2xl tabular-nums">{value ?? "—"}</strong>
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <strong className="bg-primary-soft text-primary-soft-foreground rounded-full px-3 py-1.5">
          {s.placementStatus === "PLACED" ? "Placed" : "Unplaced"}
        </strong>
        {apps &&
          s.totalApplications > 0 &&
          Object.entries(statuses).map(([key, label]) => (
            <span key={key} className="bg-surface-muted rounded-full px-3 py-1.5">
              {label} <b>{apps[key] ?? 0}</b>
            </span>
          ))}
      </div>
    </div>
  );
}

export function NextSteps({ data }: Props) {
  const updates = data.pendingUpdates ?? [],
    editable = data.editableApplications ?? [];
  const actions = data.pendingActions.filter(
    (a) =>
      !(a.type === "APPLICATION_UPDATE" && updates.some((u) => u.jobId === a.jobId)) &&
      !(a.type === "APPLICATION_EDIT_ALLOWED" && editable.some((e) => e.jobId === a.jobId)),
  );
  const link = "block border-t border-border pt-3 text-sm hover:text-primary";
  return (
    <Card className="space-y-3 p-5">
      <CardTitle>Next steps</CardTitle>
      {!actions.length && !updates.length && !editable.length && !data.upcomingRounds.length && (
        <p className="text-muted-foreground text-sm">No pending tasks or upcoming rounds.</p>
      )}
      {actions.map((a, i) => (
        <Link key={i} className={link} href={a.jobId ? "/applications/" + a.jobId : "/profile"}>
          {a.title} {a.companyName} →
        </Link>
      ))}
      {updates.map((u) => (
        <Link className={link} key={u.jobId + "-" + u.updateId} href={"/applications/" + u.jobId}>
          <strong>
            {u.companyName} · {u.jobTitle}
          </strong>
          <span className="text-muted-foreground block">
            Information requested ·{" "}
            {u.fields.map((f) => f.label + (f.required ? " (required)" : "")).join(", ")}
          </span>
        </Link>
      ))}
      {editable.map((e) => (
        <Link className={link} key={e.jobId} href={"/applications/" + e.jobId}>
          Edit application · {e.companyName} · {e.jobTitle} →
        </Link>
      ))}
      {data.upcomingRounds.map((r) => (
        <Link className={link} key={r.jobId + "-" + r.roundId} href={"/applications/" + r.jobId}>
          {r.companyName} · {r.roundName} · {formatDate(r.date, true)}
        </Link>
      ))}
    </Card>
  );
}

export function OffersAndNotices({ data }: Props) {
  const stats = data.placementStatistics;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="min-w-0 space-y-3 p-5 text-sm">
        <CardTitle>
          <Link href="/placements">Placement offers →</Link>
        </CardTitle>
        {!!stats?.awaitingPlacementConfirmation && (
          <p>Awaiting confirmation · {stats.awaitingPlacementConfirmation}</p>
        )}
        {!data.placementOffers.length && (
          <p className="text-muted-foreground">No confirmed offers yet.</p>
        )}
        {!!stats?.totalPackages && (
          <dl className="bg-surface-muted grid grid-cols-2 gap-3 rounded-lg p-3">
            {(
              [
                ["Highest", stats.highestCtc],
                ["Lowest", stats.lowestCtc],
                ["Average", stats.averageCtc],
                ["Median", stats.medianCtc],
              ] as const
            ).map(([label, amount]) => (
              <div key={label}>
                <dt className="text-muted-foreground text-xs">{label} CTC</dt>
                <dd className="font-semibold">{formatInrToLpa(amount)}</dd>
              </div>
            ))}
          </dl>
        )}
        {data.placementOffers.map((o) => (
          <div key={o.placementId} className="border-border border-t pt-3">
            <strong>
              {o.companyName} · {o.jobTitle}
            </strong>
            <p>
              {o.placementDetails?.unpaid
                ? "Unpaid"
                : [
                    o.ctc != null && formatInrToLpa(o.confirmedCtc ?? o.ctc),
                    o.stipend != null && formatStipend(Number(o.stipend)),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Pay not disclosed"}
            </p>
            <small className="text-muted-foreground">
              {formatDate(o.placedAt)}
              {o.placementDetails?.location ? " · " + String(o.placementDetails.location) : ""}
              {o.advertisedCtc != null && Number(o.advertisedCtc) !== Number(o.ctc)
                ? " · Advertised " + formatInrToLpa(o.advertisedCtc)
                : ""}
            </small>
          </div>
        ))}
      </Card>
      <Card className="min-w-0 space-y-3 p-5 text-sm">
        <CardTitle>
          <Link href="/announcements">Announcements →</Link>
        </CardTitle>
        {!data.announcements?.length && (
          <p className="text-muted-foreground">No announcements yet.</p>
        )}
        {data.announcements?.map((n) => (
          <Link
            key={n.notificationId}
            href="/announcements"
            className="border-border block border-t pt-3 wrap-anywhere"
          >
            <small className="text-muted-foreground">{formatDate(n.createdAt, true)}</small>
            <strong className="block">{n.title}</strong>
            <span className="text-muted-foreground line-clamp-2">{n.message}</span>
          </Link>
        ))}
      </Card>
    </div>
  );
}
