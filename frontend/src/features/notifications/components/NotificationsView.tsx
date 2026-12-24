"use client";
import { useMarkSeen } from "@/components/layout/StudentActivity";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Award,
  Bell,
  Briefcase,
  Check,
  CheckCheck,
  FileCheck2,
  Megaphone,
  RefreshCw,
} from "lucide-react";
import { motion } from "framer-motion";
import { Pagination } from "@/components/data/Pagination";
import { EmptyState } from "@/components/feedback/EmptyState";
import { capabilities } from "@/lib/config/capabilities";
import { ErrorState } from "@/components/feedback/ErrorState";
import { CardListSkeleton } from "@/components/feedback/Skeletons";
import { toast } from "@/components/feedback/toaster";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  fadeUp,
  interactiveHover,
  interactiveTap,
  staggerContainer,
} from "@/components/motion/variants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useMarkAllReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useStudentNotificationsFeedQuery,
  useUnreadCountQuery,
  type NotificationStatusTab,
} from "@/features/notifications/hooks/use-notifications";
import { useSupportsHover } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { PAGE_SIZE } from "@/lib/config/constants";
import { formatRelativeDate } from "@/lib/utils/date";
import { cn } from "@/lib/utils/cn";
import type { NotificationItem } from "@/types/domain";

const KIND_ICONS: Record<NotificationItem["kind"], typeof Bell> = {
  drive: Briefcase,
  application: FileCheck2,
  offer: Award,
  announcement: Megaphone,
  system: Bell,
};

function RealNotificationsFeed() {
  const [offset, setOffset] = useState(0);
  const feedQuery = useStudentNotificationsFeedQuery(50, offset, true);
  useMarkSeen(
    "notifications",
    offset === 0 ? feedQuery.data?.notifications[0]?.notificationId : undefined,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Announcements and placement updates from the Placement Cell"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void feedQuery.refetch()}
            loading={feedQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {feedQuery.isPending ? (
        <CardListSkeleton rows={3} />
      ) : feedQuery.isError ? (
        <ErrorState
          message="Could not load notifications."
          requestId={isApiError(feedQuery.error) ? feedQuery.error.requestId : undefined}
          onRetry={() => void feedQuery.refetch()}
        />
      ) : (feedQuery.data?.notifications.length ?? 0) === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="TPO announcements and placement updates will appear here."
        />
      ) : (
        <div className="space-y-3">
          {feedQuery.data!.notifications.map((item) => (
            <div
              key={item.notificationId}
              className="border-border bg-surface space-y-1.5 rounded-md border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="neutral">{item.type}</Badge>
                  <span className="text-foreground font-semibold">{item.title}</span>
                </div>
                <span className="text-muted-foreground text-xs">
                  {formatRelativeDate(item.createdAt)}
                </span>
              </div>
              <p className="text-muted-foreground text-sm">{item.message}</p>
            </div>
          ))}

          <div className="flex justify-between pt-2">
            <Button
              variant="secondary"
              disabled={offset === 0}
              onClick={() => setOffset((prev) => Math.max(0, prev - 50))}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              disabled={!feedQuery.data?.hasMore}
              onClick={() => setOffset((prev) => prev + 50)}
            >
              Next page
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Notifications center with New/History tabs, mark-read, swipe enhancement, and synced counts. */
export function NotificationsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supportsHover = useSupportsHover();

  const rawTab = searchParams.get("status");
  const activeTab: NotificationStatusTab = rawTab === "history" ? "history" : "new";
  const [page, setPage] = useState(1);

  const notifications = useNotificationsQuery(activeTab, page);
  const unreadQuery = useUnreadCountQuery();
  const markRead = useMarkNotificationReadMutation();
  const markAllRead = useMarkAllReadMutation();

  if (!capabilities.mockModules) {
    return <RealNotificationsFeed />;
  }

  const setTab = (tab: NotificationStatusTab) => {
    setPage(1);
    const next = new URLSearchParams(searchParams.toString());
    next.set("status", tab);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const handleOpenItem = (item: NotificationItem) => {
    if (!item.read) {
      markRead.mutate(item.id);
    }
    router.push(item.href || "/home");
  };

  const handleMarkAll = async () => {
    try {
      await markAllRead.mutateAsync();
      toast.success("All notifications marked as read");
    } catch (error) {
      toast.error("Could not mark notifications read", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const unreadCount = unreadQuery.data?.count ?? 0;
  const items = notifications.data?.results ?? [];
  const totalCount = notifications.data?.count ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description={
          activeTab === "new"
            ? `${unreadCount} unread ${unreadCount === 1 ? "alert" : "alerts"}.`
            : `${totalCount} archived ${totalCount === 1 ? "notification" : "notifications"}.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={notifications.isFetching}
              onClick={() => void notifications.refetch()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={unreadCount === 0 || markAllRead.isPending}
              loading={markAllRead.isPending}
              onClick={() => void handleMarkAll()}
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>Mark all as read</span>
            </Button>
          </div>
        }
      />

      <div
        role="tablist"
        aria-label="Notification status"
        className="border-border bg-surface shadow-card inline-flex rounded-sm border p-1"
      >
        {(
          [
            { key: "new", label: `New (${unreadCount})` },
            { key: "history", label: "History" },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(tab.key)}
              className={cn(
                "min-h-10 rounded-sm px-4 py-1.5 text-sm font-semibold transition-colors",
                selected
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {notifications.isPending ? (
        <CardListSkeleton rows={4} />
      ) : notifications.isError ? (
        <ErrorState
          message={
            isApiError(notifications.error)
              ? notifications.error.message
              : "Could not load notifications."
          }
          requestId={isApiError(notifications.error) ? notifications.error.requestId : undefined}
          onRetry={() => void notifications.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={activeTab === "new" ? "You're all caught up" : "No archived notifications"}
          description={
            activeTab === "new"
              ? "New placement drives, shortlists, and offer alerts will show up here."
              : "Notifications you've marked as read appear in History."
          }
          action={
            activeTab === "new"
              ? { label: "Browse drives", href: "/jobs" }
              : { label: "View new alerts", onClick: () => setTab("new") }
          }
        />
      ) : (
        <>
          <motion.ul
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="space-y-3"
          >
            {items.map((item) => {
              const Icon = KIND_ICONS[item.kind] ?? Bell;
              return (
                <motion.li
                  key={item.id}
                  variants={fadeUp}
                  drag={!item.read ? "x" : false}
                  dragConstraints={{ left: -100, right: 100 }}
                  dragSnapToOrigin
                  onDragEnd={(_e, info) => {
                    if (!item.read && Math.abs(info.offset.x) > 80) {
                      markRead.mutate(item.id);
                    }
                  }}
                  whileHover={supportsHover ? interactiveHover : undefined}
                  whileTap={interactiveTap}
                  className={cn(
                    "bg-surface shadow-card flex items-start justify-between gap-3 rounded-md border p-4 transition-colors",
                    !item.read ? "border-primary/40 bg-primary-soft/20" : "border-border",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => handleOpenItem(item)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-sm",
                        !item.read
                          ? "bg-primary-soft text-primary-soft-foreground"
                          : "bg-surface-muted text-muted-foreground",
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        {!item.read ? (
                          <span
                            className="bg-primary h-2 w-2 shrink-0 rounded-full"
                            aria-label="Unread"
                          />
                        ) : null}
                        <span className="text-foreground truncate text-sm font-semibold">
                          {item.title}
                        </span>
                      </span>
                      <span className="text-muted-foreground mt-0.5 block text-xs">
                        {item.body}
                      </span>
                      <span className="text-muted-foreground mt-1 block text-[11px] tabular-nums">
                        {formatRelativeDate(item.createdAt)}
                      </span>
                    </span>
                  </button>

                  {!item.read ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Mark "${item.title}" as read`}
                      onClick={() => markRead.mutate(item.id)}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Mark read</span>
                    </Button>
                  ) : null}
                </motion.li>
              );
            })}
          </motion.ul>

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
