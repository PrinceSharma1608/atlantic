import { DashboardData } from "@/components/providers/DashboardData";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { HomeDashboard } from "@/features/home/components/HomeDashboard";

export const metadata: Metadata = {
  title: "Home",
};

const todayFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export default async function StudentHomePage() {
  const session = await getSession();
  const firstName = session?.user.fullName?.trim().split(" ")[0] || "Student";
  const todayLabel = todayFormatter.format(new Date());

  return (
    <DashboardData role="student">
      <HomeDashboard
        completedKeys={session?.completedKeys}
        firstName={firstName}
        todayLabel={todayLabel}
      />
    </DashboardData>
  );
}
