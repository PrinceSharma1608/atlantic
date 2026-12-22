import type { Metadata } from "next";
import { AppAdminFeedbackView } from "@/features/app-admin/components/AppAdminFeedbackView";

export const metadata: Metadata = {
  title: "Feedback Inbox · App Admin",
};

export default async function AppAdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type } = await searchParams;
  return <AppAdminFeedbackView initialType={type ?? ""} />;
}
