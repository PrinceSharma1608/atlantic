"use client";
import { Pick, Directory } from "./Controls";
import { useTpoPlacementOptionsQuery } from "../hooks/use-tpo-admin";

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
  const [scope, setScope] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const options = useTpoPlacementOptionsQuery().data;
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
    if (!scope || (scope === "reg_nos" ? !ids.length : scope !== "ALL" && !scopeValue))
      return toast.error("Choose an audience");
    const recipients =
      scope === "ALL"
        ? { all: true }
        : scope === "reg_nos"
          ? { reg_nos: ids }
          : { [scope]: Number(scopeValue) };

    try {
      const res = await mutation.mutateAsync({ title, message, recipients });
      setSavedRecord(res);
      setScope("");
      setIds([]);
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

      <div className="border-border bg-surface-muted/50 text-muted-foreground flex items-start gap-2.5 rounded-md border p-3.5 text-xs">
        <Info className="text-primary mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Announcements are stored in the database (`POST /api/tpo/announcements/`). Student feed,
          email, and push delivery are not yet enabled on the backend.
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="text-primary size-4" aria-hidden="true" />
            Compose announcement
          </CardTitle>
          <CardDescription>Specify target audience and announcement body.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Pick
                label="Audience"
                value={scope}
                required
                items={[
                  ["ALL", "All students"],
                  ["batch", "Admission batch"],
                  ["degree_id", "Degree"],
                  ["program_id", "Program"],
                  ["reg_nos", "Selected students"],
                ]}
                onChange={(v) => {
                  setScope(v);
                  setScopeValue("");
                  setIds([]);
                }}
              />
              {scope === "reg_nos" ? (
                <Directory
                  selected={ids}
                  toggle={(id) =>
                    setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
                  }
                />
              ) : scope && scope !== "ALL" ? (
                <Pick
                  label="Recipients"
                  value={scopeValue}
                  required
                  items={
                    scope === "batch"
                      ? (options?.batches.map((y) => [y, String(y)]) ?? [])
                      : scope === "degree_id"
                        ? (options?.degrees.map((d) => [d.degreeId, d.degreeName]) ?? [])
                        : (options?.programs.map((p) => [p.programId, p.label]) ?? [])
                  }
                  onChange={setScopeValue}
                />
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
            <CheckCircle2 className="text-success mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Stored announcement #{savedRecord.notificationId}</p>
              <p className="text-muted-foreground">
                “{savedRecord.title}” saved to the announcement store (no push/email delivery
                claimed).
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
