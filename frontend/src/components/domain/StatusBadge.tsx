import type { LucideIcon } from "lucide-react";
import { AlertTriangle, CheckCircle2, Clock, Info, MinusCircle, XCircle } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export type KnownStatus =
  | "open"
  | "enrolled"
  | "selected"
  | "done"
  | "accepted"
  | "verified"
  | "flagged"
  | "eligible"
  | "upcoming"
  | "in_process"
  | "pending"
  | "scheduled"
  | "closed"
  | "rejected"
  | "failed"
  | "not_eligible"
  | "shortlisted"
  | "applied"
  | "info"
  | "withdrawn"
  | "expired"
  | "declined";

interface StatusConfig {
  variant: NonNullable<BadgeProps["variant"]>;
  icon: LucideIcon;
  label: string;
}

const STATUS_MAP: Record<KnownStatus, StatusConfig> = {
  open: { variant: "success", icon: CheckCircle2, label: "Open" },
  enrolled: { variant: "success", icon: CheckCircle2, label: "Enrolled" },
  selected: { variant: "success", icon: CheckCircle2, label: "Selected" },
  done: { variant: "success", icon: CheckCircle2, label: "Done" },
  accepted: { variant: "success", icon: CheckCircle2, label: "Accepted" },
  verified: { variant: "success", icon: CheckCircle2, label: "Verified" },
  eligible: { variant: "success", icon: CheckCircle2, label: "Eligible" },

  upcoming: { variant: "warning", icon: Clock, label: "Upcoming" },
  in_process: { variant: "warning", icon: Clock, label: "In process" },
  pending: { variant: "warning", icon: Clock, label: "Pending" },
  scheduled: { variant: "warning", icon: Clock, label: "Scheduled" },

  closed: { variant: "danger", icon: XCircle, label: "Closed" },
  rejected: { variant: "danger", icon: XCircle, label: "Rejected" },
  failed: { variant: "danger", icon: XCircle, label: "Failed" },
  flagged: { variant: "danger", icon: AlertTriangle, label: "Flagged" },
  not_eligible: { variant: "danger", icon: XCircle, label: "Not eligible" },

  shortlisted: { variant: "info", icon: Info, label: "Shortlisted" },
  applied: { variant: "info", icon: Info, label: "Applied" },
  info: { variant: "info", icon: Info, label: "Info" },

  withdrawn: { variant: "neutral", icon: MinusCircle, label: "Withdrawn" },
  expired: { variant: "neutral", icon: MinusCircle, label: "Expired" },
  declined: { variant: "neutral", icon: MinusCircle, label: "Declined" },
};

export interface StatusBadgeProps {
  status: KnownStatus;
  label?: string;
  className?: string;
}

/** Accessible status badge combining semantic color, icon, and text label. */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const config = STATUS_MAP[status];
  const Icon = config.icon;
  return (
    <Badge variant={config.variant} className={className}>
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{label ?? config.label}</span>
    </Badge>
  );
}
