"use client";

import { useState } from "react";
import { Award, Briefcase, CheckCircle2, Clock, XCircle } from "lucide-react";
import { motion } from "framer-motion";
import { StatusBadge } from "@/components/domain/StatusBadge";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveDialog } from "@/components/ui/ResponsiveDialog";
import {
  useAcceptOfferMutation,
  useDeclineOfferMutation,
  useOffersQuery,
} from "@/features/offers/hooks/use-offers";
import { useSupportsHover } from "@/hooks/use-media-query";
import { isApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/utils/date";
import { formatCtcLpa } from "@/lib/utils/format";
import type { OfferItem } from "@/types/domain";

interface PendingAction {
  offer: OfferItem;
  action: "accept" | "decline";
}

/** Student offers screen with status badges, confirmation dialog/sheet, and empty state. */
export function OffersView() {
  const supportsHover = useSupportsHover();
  const offersQuery = useOffersQuery();
  const acceptMutation = useAcceptOfferMutation();
  const declineMutation = useDeclineOfferMutation();
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Offers" description="Review and respond to placement offers" />
        <ComingSoonState
          title="Offers are coming soon"
          description="Placement offer letters and acceptance tracking will launch in a future update."
        />
      </div>
    );
  }

  const isMutating = acceptMutation.isPending || declineMutation.isPending;

  const handleConfirmDecision = async () => {
    if (!pendingAction) return;
    const { offer, action } = pendingAction;

    try {
      if (action === "accept") {
        await acceptMutation.mutateAsync(offer.id);
        toast.success(
          `Offer accepted from ${offer.company}`,
          "The Placement Cell has been notified.",
        );
      } else {
        await declineMutation.mutateAsync(offer.id);
        toast.info(
          `Offer declined from ${offer.company}`,
          "Your status for this offer is now declined.",
        );
      }
      setPendingAction(null);
    } catch (error) {
      toast.error(
        action === "accept" ? "Could not accept offer" : "Could not decline offer",
        {
          description: isApiError(error) ? error.message : undefined,
          requestId: isApiError(error) ? error.requestId : undefined,
        }
      );
    }
  };

  const offers = offersQuery.data ?? [];
  const pendingCount = offers.filter((item) => item.status === "pending").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Offers"
        description={
          pendingCount > 0
            ? `${pendingCount} ${pendingCount === 1 ? "offer" : "offers"} awaiting your response.`
            : "Review your formal placement offers and responses."
        }
      />

      {offersQuery.isLoading ? <CardListSkeleton rows={2} /> : null}

      {!offersQuery.isLoading && offersQuery.isError ? (
        <ErrorState
          title="Could not load offers"
          message={
            isApiError(offersQuery.error)
              ? offersQuery.error.message
              : "Unable to fetch your offer letters right now."
          }
          requestId={isApiError(offersQuery.error) ? offersQuery.error.requestId : undefined}
          onRetry={() => void offersQuery.refetch()}
        />
      ) : null}

      {!offersQuery.isLoading && !offersQuery.isError && offers.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No offers yet"
          description="Your extended job offers will appear here once companies finalize selections."
          action={{ label: "Browse open drives", href: "/jobs" }}
        />
      ) : null}

      {!offersQuery.isLoading && !offersQuery.isError && offers.length > 0 ? (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
        >
          {offers.map((offer) => (
            <motion.div
              key={offer.id}
              variants={fadeUp}
              whileHover={supportsHover ? interactiveHover : undefined}
              whileTap={offer.status === "pending" ? interactiveTap : undefined}
            >
              <Card className="flex h-full flex-col justify-between">
                <CardHeader className="space-y-2 pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {offer.company}
                      </p>
                      <CardTitle className="mt-1 text-lg">{offer.role}</CardTitle>
                    </div>
                    <StatusBadge status={offer.status} />
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3 rounded-sm border border-border bg-muted/40 p-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Compensation</p>
                      <p className="mt-0.5 font-semibold text-foreground">
                        {formatCtcLpa(offer.ctcLpa)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Respond by</p>
                      <p className="mt-0.5 flex items-center gap-1 font-medium text-foreground">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>{formatDate(offer.respondBy)}</span>
                      </p>
                    </div>
                  </div>

                  {offer.termsNote ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {offer.termsNote}
                    </p>
                  ) : null}
                </CardContent>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-border/70 pt-4">
                  {offer.status === "pending" ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => setPendingAction({ offer, action: "decline" })}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Decline</span>
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setPendingAction({ offer, action: "accept" })}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Accept offer</span>
                      </Button>
                    </>
                  ) : (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Response recorded ({offer.status}).</span>
                    </p>
                  )}
                </div>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      ) : null}

      <ResponsiveDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open && !isMutating) {
            setPendingAction(null);
          }
        }}
        title={
          pendingAction?.action === "accept"
            ? `Accept offer from ${pendingAction.offer.company}?`
            : `Decline offer from ${pendingAction?.offer.company ?? ""}?`
        }
        description={
          pendingAction?.action === "accept"
            ? `You are accepting the ${pendingAction.offer.role} offer at ${formatCtcLpa(pendingAction.offer.ctcLpa)}. Under placement policy, accepting a formal offer may restrict eligibility for subsequent drives.`
            : `You are declining the ${pendingAction?.offer.role ?? ""} offer from ${pendingAction?.offer.company ?? ""}. This decision cannot be undone from the portal.`
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isMutating}
              onClick={() => setPendingAction(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingAction?.action === "decline" ? "danger" : "primary"}
              loading={isMutating}
              onClick={() => void handleConfirmDecision()}
            >
              {pendingAction?.action === "accept" ? "Confirm acceptance" : "Confirm decline"}
            </Button>
          </>
        }
      >
        {pendingAction ? (
          <div className="rounded-sm border border-border bg-muted/50 p-3 text-sm">
            <p className="font-medium text-foreground">
              {pendingAction.offer.company} — {pendingAction.offer.role}
            </p>
            <p className="mt-1 text-muted-foreground">
              Package: {formatCtcLpa(pendingAction.offer.ctcLpa)} · Deadline:{" "}
              {formatDate(pendingAction.offer.respondBy)}
            </p>
          </div>
        ) : null}
      </ResponsiveDialog>
    </div>
  );
}
