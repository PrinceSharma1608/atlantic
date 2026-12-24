"use client";
import { useMarkSeen } from "@/components/layout/StudentActivity";

import { useState } from "react";
import { Megaphone, Paperclip, Pin } from "lucide-react";
import { motion } from "framer-motion";
import { Pagination } from "@/components/data/Pagination";
import { useStudentNotificationsFeedQuery } from "@/features/notifications/hooks/use-notifications";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { fadeUp, staggerContainer } from "@/components/motion/variants";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useAnnouncementsQuery } from "@/features/announcements/hooks/use-announcements";
import { useCyclesQuery } from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { PAGE_SIZE } from "@/lib/config/constants";
import { formatDate } from "@/lib/utils/date";
import { sanitizeHref, sanitizeHtml } from "@/lib/utils/sanitize";

/**
 * Announcements feed:
 * - Auto-selects the active enrolled cycle; shows a cycle switcher only when > 1 cycle exists.
 * - Sorts pinned items first and sanitizes HTML bodies via DOMPurify allowlist.
 */
export function AnnouncementsView() {
  const cycles = useCyclesQuery();
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(null);
  const [page, setPage] = useState(1);

  const cycleList = cycles.data ?? [];
  const defaultCycle =
    cycleList.find((c) => c.isActive && c.enrolled) ??
    cycleList.find((c) => c.enrolled) ??
    cycleList[0] ??
    null;
  const activeCycleId = selectedCycleId ?? defaultCycle?.id ?? null;

  const announcements = useAnnouncementsQuery(activeCycleId, page);

  const feed = useStudentNotificationsFeedQuery(
    50,
    (page - 1) * 50,
    !capabilities.mockModules,
    true,
  );
  useMarkSeen(
    "announcements",
    page === 1 ? feed.data?.notifications[0]?.notificationId : undefined,
  );
  if (!capabilities.mockModules) {
    const notices = feed.data?.notifications.filter((n) => n.type === "ANNOUNCEMENT") ?? [];
    return (
      <div className="space-y-4">
        <PageHeader title="Announcements" description="Official notices from the placement cell" />
        {feed.isPending ? (
          <CardListSkeleton rows={2} />
        ) : feed.isError ? (
          <ErrorState message="Unable to load notices" onRetry={() => void feed.refetch()} />
        ) : !notices.length ? (
          <p>No announcements yet.</p>
        ) : (
          notices.map((n) => (
            <Card className="p-5" key={n.notificationId}>
              <small>{formatDate(n.createdAt, true)}</small>
              <h2 className="font-semibold">{n.title}</h2>
              <p className="whitespace-pre-wrap">{n.message}</p>
            </Card>
          ))
        )}
        <div className="flex justify-between">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Newer
          </button>
          <button disabled={!feed.data?.hasMore} onClick={() => setPage(page + 1)}>
            Older
          </button>
        </div>
      </div>
    );
  }

  const sortedItems = [...(announcements.data?.results ?? [])].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
  });

  const totalCount = announcements.data?.count ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Announcements"
        description={
          defaultCycle
            ? `Updates for ${defaultCycle.name}.`
            : "Placement Cell notices and schedules."
        }
        actions={
          cycleList.length > 1 ? (
            <select
              aria-label="Select placement cycle"
              value={activeCycleId ?? ""}
              onChange={(e) => {
                setSelectedCycleId(Number(e.target.value));
                setPage(1);
              }}
              className="border-border bg-surface text-foreground min-h-11 rounded-sm border px-3 text-sm"
            >
              {cycleList.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      {cycles.isPending || announcements.isPending ? (
        <CardListSkeleton rows={3} />
      ) : cycles.isError || announcements.isError ? (
        <ErrorState
          message={
            isApiError(announcements.error)
              ? announcements.error.message
              : "Could not load announcements."
          }
          requestId={isApiError(announcements.error) ? announcements.error.requestId : undefined}
          onRetry={() => void announcements.refetch()}
        />
      ) : sortedItems.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No announcements yet"
          description="No notices from the placement cell yet."
          action={{ label: "Browse drives", href: "/jobs" }}
        />
      ) : (
        <>
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="space-y-4"
          >
            {sortedItems.map((item) => {
              const safeHtml = sanitizeHtml(item.bodyHtmlSafe);
              const safeAttachments = item.attachments
                .map((att) => ({ ...att, safeUrl: sanitizeHref(att.url) }))
                .filter((att): att is typeof att & { safeUrl: string } => Boolean(att.safeUrl));
              return (
                <motion.div key={item.id} variants={fadeUp}>
                  <Card
                    className={item.pinned ? "border-primary/40 bg-primary-soft/15" : undefined}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.pinned ? (
                          <Badge variant="primary">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            <span>Pinned</span>
                          </Badge>
                        ) : null}
                        <h2 className="text-foreground text-lg font-bold">{item.title}</h2>
                      </div>
                      <span className="text-muted-foreground text-xs tabular-nums">
                        {formatDate(item.postedAt, true)}
                      </span>
                    </div>

                    <div
                      className="text-foreground [&_a]:text-primary space-y-2 text-sm leading-6 [&_a]:font-semibold [&_a]:underline [&_li]:ml-5 [&_ul]:list-disc"
                      dangerouslySetInnerHTML={{ __html: safeHtml }}
                    />

                    {safeAttachments.length > 0 ? (
                      <div className="border-border mt-4 flex flex-wrap gap-2 border-t pt-3">
                        {safeAttachments.map((att) => (
                          <a
                            key={att.name}
                            href={att.safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="border-border bg-surface-muted/50 text-foreground hover:border-primary/40 hover:text-primary inline-flex min-h-9 items-center gap-1.5 rounded-sm border px-3 py-1 text-xs font-semibold"
                          >
                            <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{att.name}</span>
                          </a>
                        ))}
                      </div>
                    ) : null}
                  </Card>
                </motion.div>
              );
            })}
          </motion.div>

          <Pagination
            page={page}
            totalCount={totalCount}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
