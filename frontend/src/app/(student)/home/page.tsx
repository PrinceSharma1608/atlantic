import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, CheckCircle2, User } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Home",
};

export default async function StudentHomePage() {
  const session = await getSession();
  const firstName = session?.user.fullName.split(" ")[0] ?? "Student";

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hi, ${firstName}`}
        description="Your placement workspace is ready. Full student modules arrive in Phase 2."
      />

      <Card>
        <CardHeader>
          <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-pill bg-success-soft text-success-soft-foreground">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle>Authentication &amp; onboarding verified</CardTitle>
          <CardDescription>
            Signed in as <span className="font-medium text-foreground">{session?.user.email}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button asChild>
            <Link href="/jobs">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <span>Browse drives</span>
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/profile">
              <User className="h-4 w-4" aria-hidden="true" />
              <span>My profile</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
