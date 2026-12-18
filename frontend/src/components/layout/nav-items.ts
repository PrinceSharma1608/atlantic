import type { LucideIcon } from "lucide-react";
import {
  Award,
  Bell,
  Briefcase,
  Calendar,
  FileCheck2,
  FileSpreadsheet,
  HelpCircle,
  Home,
  LayoutDashboard,
  Megaphone,
  User,
  Users,
} from "lucide-react";

export interface NavItem {
  key: string;
  label: string;
  mobileLabel?: string;
  href: string;
  icon: LucideIcon;
}

export const STUDENT_PRIMARY_NAV: NavItem[] = [
  { key: "home", label: "Home", href: "/home", icon: Home },
  { key: "jobs", label: "Jobs", href: "/jobs", icon: Briefcase },
  {
    key: "applications",
    label: "Applications",
    mobileLabel: "Applied",
    href: "/applications",
    icon: FileCheck2,
  },
  {
    key: "notifications",
    label: "Notifications",
    mobileLabel: "Alerts",
    href: "/notifications",
    icon: Bell,
  },
  { key: "announcements", label: "Announcements", href: "/announcements", icon: Megaphone },
  { key: "offers", label: "My Offers", href: "/offers", icon: Award },
  { key: "calendar", label: "Calendar", href: "/calendar", icon: Calendar },
  { key: "profile", label: "My Profile", mobileLabel: "Profile", href: "/profile", icon: User },
  { key: "help", label: "Help", href: "/help", icon: HelpCircle },
];

export const STUDENT_BOTTOM_NAV_KEYS = [
  "home",
  "jobs",
  "applications",
  "notifications",
  "profile",
] as const;

export const STUDENT_MORE_SHEET_KEYS = [
  "announcements",
  "offers",
  "calendar",
  "help",
] as const;

export const ADMIN_PRIMARY_NAV: NavItem[] = [
  { key: "admin-dashboard", label: "Overview", href: "/admin/dashboard", icon: LayoutDashboard },
  { key: "admin-jobs", label: "Jobs", href: "/admin/jobs", icon: Briefcase },
  {
    key: "admin-imports",
    label: "Excel Import",
    mobileLabel: "Import",
    href: "/admin/imports",
    icon: FileSpreadsheet,
  },
  { key: "admin-students", label: "Students", href: "/admin/students", icon: Users },
];

export const ADMIN_BOTTOM_NAV_KEYS = [
  "admin-dashboard",
  "admin-jobs",
  "admin-imports",
  "admin-students",
] as const;
