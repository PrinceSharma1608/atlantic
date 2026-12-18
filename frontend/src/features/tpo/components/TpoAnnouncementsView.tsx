"use client";

import { useState } from "react";
import { CheckCircle2, Info, Megaphone } from "lucide-react";
import { TpoAccessDenied } from "@/components/feedback/TpoAccessDenied";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTpoCreateAnnouncementMutation } from "@/features/tpo/hooks/use-tpo-admin";
import { isApiError } from "@/lib/api/errors";
import type { TpoAnnouncementResponse } from "@/types/domain";

export function TpoAnnouncementsView() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [scope, setScope] = useState<"ALL" | "BATCH" | "JOB">("ALL");
  const [scopeValue, setScopeValue] = useState("");
  const [savedRecord, setSavedRecord] = useState<TpoAnnouncementResponse | null>(null);

  const mutation = useTpoCreateAnnouncementMutation();

  if (mutation.isError && isApiError(mutation.error) && mutation.error.status === 403) {
    return (
      <div className="space-y-6">
        <PageHeader title="Announcements" />
        <TpoAccessDenied message={mutation.error.message} />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error("Title and message are required");
      return;
    }
    const recipients: Record<string, unknown> =
      scope === "ALL"
        ? { scope: "ALL" }
        : scope === "BATCH"
          ? { batch: scopeValue.trim() ? Number(scopeValue.trim()) : undefined }
          : { job_id: scopeValue.trim() ? Number(scopeValue.trim()) : undefined };

    try {
      const res = await mutation.mutateAsync({ title, message, recipients });
      setSavedRecord(res);
      setTitle("");
      setMessage("");
      toast.success("Announcement stored", "Saved in the backend announcement log.");
    } catch (error) {
      toast.error(isApiError(error) ? error.message : "Could not save announcement");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Announcements"
        description="Create and store placement cell announcements."
      />

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/50 p-3.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Announcements are stored in the database (`POST /api/tpo/announcements/`). Student feed,
          email, and push delivery are not yet enabled on the backend.
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="size-4 text-primary" aria-hidden="true" />
            Compose announcement
          </CardTitle>
          <CardDescription>Specify target audience and announcement body.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ann-scope">Audience</Label>
                <select
                  id="ann-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "ALL" | "BATCH" | "JOB")}
                  className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--fg)]"
                >
                  <option value="ALL">All students</option>
                  <option value="BATCH">Specific graduation batch</option>
                  <option value="JOB">Applicants of a specific job</option>
                </select>
              </div>
              {scope !== "ALL" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ann-scope-val">
                    {scope === "BATCH" ? "Graduation year" : "Job ID"}
                  </Label>
                  <Input
                    id="ann-scope-val"
                    inputMode="numeric"
                    placeholder={scope === "BATCH" ? "e.g. 2028" : "e.g. 3"}
                    value={scopeValue}
                    onChange={(e) => setScopeValue(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-title">Title</Label>
              <Input
                id="ann-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Pre-placement talk schedule"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-message">Message</Label>
              <Textarea
                id="ann-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write the announcement details…"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={mutation.isPending}>
                Save announcement
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {savedRecord ? (
        <Card className="border-success/30 bg-success-soft/15">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-semibold">Stored announcement #{savedRecord.notificationId}</p>
              <p className="text-muted-foreground">
                “{savedRecord.title}” saved to the announcement store (no push/email delivery claimed).
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
