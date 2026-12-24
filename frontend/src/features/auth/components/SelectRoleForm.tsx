"use client";
import { Flyer } from "@/components/feedback/Flyer";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { Button } from "@/components/ui/button";
import { resolvePostLoginRoute } from "@/lib/auth/guards";
import {
  getStoredRoleSelection,
  isApiError,
  useSelectRoleMutation,
} from "@/features/auth/hooks/use-auth";

const emptySubscribe = () => () => {};

/** Staff onboarding role selection (`TPO` or `HOD`) with explicit confirmation before submitting. */
export function SelectRoleForm() {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const roleSelection = hydrated ? getStoredRoleSelection() : null;
  const selectRole = useSelectRoleMutation();
  const [chosenRole, setChosenRole] = useState<string>("");
  const [confirmed, setConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!hydrated) {
    return <Flyer />;
  }

  if (!roleSelection) {
    return (
      <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-5">
        <div className="border-border bg-surface-muted flex items-start gap-3 rounded-lg border p-4 text-sm">
          <ShieldCheck className="text-primary mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-foreground font-semibold">Role selection session expired</p>
            <p className="text-muted-foreground">
              Please log in again with your new password to continue selecting your staff role.
            </p>
          </div>
        </div>
        <Button asChild className="w-full">
          <Link href="/login">Back to login</Link>
        </Button>
      </motion.div>
    );
  }

  const allowedRoles = roleSelection.availableRoles.filter((r) => r === "TPO" || r === "HOD");

  const handleConfirm = async () => {
    setFormError(null);
    if (!chosenRole) {
      setFormError("Select a role to continue.");
      return;
    }
    try {
      const res = await selectRole.mutateAsync({
        roleSelectionToken: roleSelection.token,
        role: chosenRole,
      });
      router.replace(resolvePostLoginRoute(res.user));
      router.refresh();
    } catch (error) {
      setFormError(
        isApiError(error) ? error.message : "Could not save role selection. Please log in again.",
      );
    }
  };

  return (
    <motion.div variants={fadeUp} initial="hidden" animate="show" className="space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-bold tracking-tight">
          Select your staff role
        </h1>
        <p className="text-muted-foreground mt-1.5 text-sm">
          Role selection applies immediately and cannot be changed from self-service.
        </p>
      </div>

      {formError ? (
        <div
          role="alert"
          className="border-danger/40 bg-danger-soft text-danger-soft-foreground flex items-start gap-2.5 rounded-md border p-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="grid gap-3">
        {allowedRoles.map((roleOpt) => {
          const active = chosenRole === roleOpt;
          return (
            <button
              key={roleOpt}
              type="button"
              onClick={() => {
                setChosenRole(roleOpt);
                setConfirmed(false);
              }}
              className={`flex items-start justify-between rounded-lg border p-4 text-left transition ${
                active
                  ? "border-primary bg-primary-soft/20"
                  : "border-border bg-surface hover:border-primary/40"
              }`}
            >
              <div>
                <p className="text-foreground font-semibold">{roleOpt}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {roleOpt === "TPO"
                    ? "Manage placement drives, applicants, corrections, batches, semesters, and reports."
                    : "Head of Department staff account."}
                </p>
              </div>
              {active ? <CheckCircle2 className="text-primary h-5 w-5 shrink-0" /> : null}
            </button>
          );
        })}
      </div>

      {chosenRole && !confirmed ? (
        <Button type="button" className="w-full" onClick={() => setConfirmed(true)}>
          Continue as {chosenRole}
        </Button>
      ) : null}

      {chosenRole && confirmed ? (
        <div className="border-warning/40 bg-warning-soft/20 space-y-3 rounded-lg border p-4">
          <p className="text-foreground text-sm font-medium">
            Confirm role: <span className="font-bold">{chosenRole}</span>? This takes effect
            immediately.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => setConfirmed(false)}
            >
              Change
            </Button>
            <Button
              type="button"
              className="flex-1"
              loading={selectRole.isPending}
              onClick={() => void handleConfirm()}
            >
              Confirm {chosenRole}
            </Button>
          </div>
        </div>
      ) : null}
    </motion.div>
  );
}
