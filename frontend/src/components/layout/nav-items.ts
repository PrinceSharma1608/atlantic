import {
  Award,
  BarChart3,
  Bell,
  Briefcase,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  FileEdit,
  FileSpreadsheet,
  HelpCircle,
  Home,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  MessageSquarePlus,
  Settings2,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { capabilities } from "@/lib/config/capabilities";

export interface NavItem {
  key: string;
  label: string;
  mobileLabel?: string;
  href: string;
  icon: LucideIcon;
  badgeKey?: "unreadNotifications";
}

const ALL_STUDENT_NAV: NavItem[] = [
  { key: "home", label: "Home", href: "/home", icon: Home },
  { key: "jobs", label: "Jobs", href: "/jobs", icon: Briefcase },
  { key: "applications", label: "Applications", href: "/applications", icon: ClipboardList },
  { key: "placements", label: "Placements", href: "/placements", icon: Award },
  { key: "profile", label: "Profile", href: "/profile", icon: UserCheck },
  { key: "corrections", label: "Corrections", href: "/corrections", icon: FileEdit },
  {
    key: "notifications",
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    badgeKey: "unreadNotifications" as const,
  },
  { key: "announcements", label: "Announcements", href: "/announcements", icon: Megaphone },
  { key: "report-issue", label: "Report Issue", href: "/report-issue", icon: MessageSquarePlus },
  ...(capabilities.mockModules
    ? [
        { key: "offers", label: "Offers", href: "/offers", icon: Award },
        { key: "calendar", label: "Calendar", href: "/calendar", icon: CalendarDays },
        { key: "help", label: "Help", href: "/help", icon: HelpCircle },
      ]
    : []),
];

export const STUDENT_PRIMARY_NAV: NavItem[] = ALL_STUDENT_NAV;

export const STUDENT_BOTTOM_NAV_KEYS = [
  "home",
  "jobs",
  "applications",
  "placements",
  "profile",
] as const;
export const STUDENT_MORE_SHEET_KEYS = capabilities.mockModules
  ? ([
      "corrections",
      "announcements",
      "notifications",
      "report-issue",
      "offers",
      "calendar",
      "help",
    ] as const)
  : (["corrections", "announcements", "notifications", "report-issue"] as const);

export const ADMIN_PRIMARY_NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { key: "jobs", label: "Jobs", href: "/admin/jobs", icon: Briefcase },
  { key: "corrections", label: "Corrections", href: "/admin/corrections", icon: FileCheck2 },
  { key: "reports", label: "Reports", href: "/admin/reports", icon: BarChart3 },
  { key: "announcements", label: "Announcements", href: "/admin/announcements", icon: Megaphone },
  { key: "students", label: "Students", href: "/admin/students", icon: Users },
  { key: "settings", label: "Batches & Semesters", href: "/admin/settings", icon: Settings2 },
  { key: "report-issue", label: "Report Issue", href: "/report-issue", icon: MessageSquarePlus },
  ...(capabilities.mockModules
    ? [{ key: "imports", label: "CGPA Import", href: "/admin/imports", icon: FileSpreadsheet }]
    : []),
];

export const ADMIN_BOTTOM_NAV_KEYS = ["dashboard", "jobs", "corrections", "reports"] as const;
export const ADMIN_MORE_SHEET_KEYS = capabilities.mockModules
  ? (["announcements", "settings", "report-issue", "imports", "students"] as const)
  : (["students", "announcements", "settings", "report-issue"] as const);

export const APP_ADMIN_NAV: NavItem[] = [
  { key: "app-admin", label: "App Dashboard", href: "/app-admin", icon: LayoutDashboard },
  { key: "feedback", label: "Feedback Inbox", href: "/app-admin/feedback", icon: MessageSquare },
  { key: "report-issue", label: "Report Issue", href: "/report-issue", icon: MessageSquarePlus },
];
export const APP_ADMIN_BOTTOM_KEYS = ["app-admin", "feedback", "report-issue"] as const;
