"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, Info, MessageSquarePlus } from "lucide-react";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitFeedbackMutation } from "@/features/app-admin/hooks/use-app-admin";
import { isApiError } from "@/lib/api/errors";

export function ReportIssueView() {
  const pathname = usePathname();
  const [type, setType] = useState<"ISSUE" | "FEEDBACK">("ISSUE");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [submittedId, setSubmittedId] = useState<number | null>(null);

  const mutation = useSubmitFeedbackMutation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error("Enter both a title and description.");
      return;
    }
    try {
      const res = await mutation.mutateAsync({
        type,
        title,
        message,
        pagePath: pathname,
      });
      setSubmittedId(res.feedbackId);
      setTitle("");
      setMessage("");
      toast.success(`Submitted #${res.feedbackId}`);
    } catch (error) {
      toast.error(isApiError(error) ? error.message : "Could not submit report");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Report a Problem or Feedback"
        description="Send bug reports or suggestions directly to the App Admin."
      />

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-surface-muted/50 p-3.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Your account ID and role are visible to the App Admin. Never include passwords, OTPs,
          Aadhaar, PAN, or private documents in your message.
        </span>
      </div>

      {submittedId !== null ? (
        <Card className="border-success/40 bg-success-soft/20">
          <CardContent className="flex items-center gap-3 p-4 text-sm">
            <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
            <span>
              Thank you! Reference number: <span className="font-bold">#{submittedId}</span>
            </span>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquarePlus className="size-4 text-primary" aria-hidden="true" />
            Submission details
          </CardTitle>
          <CardDescription>Title up to 150 characters; message up to 5,000 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fb-type">Type</Label>
              <select
                id="fb-type"
                value={type}
                onChange={(e) => setType(e.target.value as "ISSUE" | "FEEDBACK")}
                className="h-11 w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
              >
                <option value="ISSUE">Problem / Bug (ISSUE)</option>
                <option value="FEEDBACK">Suggestion / Feedback (FEEDBACK)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-title">Short title</Label>
              <Input
                id="fb-title"
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Resume upload did not save"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fb-msg">What happened?</Label>
              <Textarea
                id="fb-msg"
                rows={4}
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the steps and what you expected to see…"
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" loading={mutation.isPending}>
                Submit report
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
