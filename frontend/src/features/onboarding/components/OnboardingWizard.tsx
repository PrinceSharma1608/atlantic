"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AlertTriangle, LogOut, Moon, Sun } from "lucide-react";
import { motion } from "framer-motion";
import { fadeUp } from "@/components/motion/variants";
import { useTheme } from "@/components/providers/theme-provider";
import { toast } from "@/components/feedback/toaster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FileDropzone } from "@/components/ui/FileDropzone";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Stepper } from "@/components/ui/Stepper";
import { isApiError, useLogoutMutation } from "@/features/auth/hooks/use-auth";
import {
  useOnboardingProfile,
  useSaveOnboardingMutation,
  useUploadOnboardingResumeMutation,
} from "@/features/onboarding/hooks/use-onboarding";
import { linksSchema, personalDetailsSchema } from "@/lib/validation/schemas";
import type { User } from "@/types/domain";

const ONBOARDING_STEPS = [
  { id: "personal", title: "Personal details", description: "Name, phone, WhatsApp, DOB" },
  { id: "links", title: "Profiles & links", description: "Optional · pending backend" },
  { id: "resume", title: "Resume", description: "PDF upload (max 2 MB)" },
];

type PersonalValues = z.infer<typeof personalDetailsSchema>;
type LinksValues = z.infer<typeof linksSchema>;

export interface OnboardingWizardProps {
  initialUser: User;
}

/** Resumable 3-step onboarding wizard aligned with backend Student profile fields. */
export function OnboardingWizard({ initialUser }: OnboardingWizardProps) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const logout = useLogoutMutation();
  const { data: profile } = useOnboardingProfile();
  const saveStep = useSaveOnboardingMutation();
  const uploadResume = useUploadOnboardingResumeMutation();

  const [step, setStep] = useState(() => Math.min(2, Math.max(0, initialUser.onboardingStep)));
  const [sameAsPhone, setSameAsPhone] = useState(false);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [setAsPrimary, setSetAsPrimary] = useState(true);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const personalForm = useForm<PersonalValues>({
    resolver: zodResolver(personalDetailsSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: initialUser.fullName || "",
      gender: "male",
      phone: "",
      whatsappNumber: "",
      dateOfBirth: "",
      personalEmail: "",
    },
  });

  const linksForm = useForm<LinksValues>({
    resolver: zodResolver(linksSchema),
    mode: "onBlur",
    defaultValues: {
      linkedinUrl: "",
      githubUrl: "",
      portfolioUrl: "",
    },
  });

  const phoneValue = useWatch({ control: personalForm.control, name: "phone" });

  useEffect(() => {
    if (sameAsPhone) {
      personalForm.setValue("whatsappNumber", phoneValue ?? "", {
        shouldValidate: Boolean(phoneValue),
      });
    }
  }, [sameAsPhone, phoneValue, personalForm]);

  useEffect(() => {
    if (!profile) return;
    if (!personalForm.formState.isDirty) {
      personalForm.reset({
        fullName: profile.fullName || initialUser.fullName || "",
        gender:
          profile.gender === "female" ||
          profile.gender === "other" ||
          profile.gender === "prefer_not_to_say"
            ? profile.gender
            : "male",
        phone: profile.phone ?? "",
        whatsappNumber: profile.whatsappNumber ?? "",
        dateOfBirth: profile.dateOfBirth ?? "",
        personalEmail: profile.personalEmail ?? "",
      });
    }
    if (!linksForm.formState.isDirty) {
      linksForm.reset({
        linkedinUrl: profile.linkedinUrl ?? "",
        githubUrl: profile.githubUrl ?? "",
        portfolioUrl: profile.portfolioUrl ?? "",
      });
    }
  }, [profile, initialUser.fullName, personalForm, linksForm]);

  const hasUnsavedChanges =
    personalForm.formState.isDirty || linksForm.formState.isDirty || resumeFile !== null;

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const handlePersonalSubmit = async (values: PersonalValues) => {
    try {
      await saveStep.mutateAsync({ ...values, onboardingStep: 1 });
      personalForm.reset(values);
      toast.success("Personal details saved");
      setStep(1);
    } catch (error) {
      toast.error("Could not save details", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleLinksSubmit = async (values: LinksValues) => {
    try {
      await saveStep.mutateAsync({ ...values, onboardingStep: 2 });
      linksForm.reset(values);
      toast.success("Links saved");
      setStep(2);
    } catch (error) {
      toast.error("Could not save links", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleSkipLinks = async () => {
    try {
      await saveStep.mutateAsync({ onboardingStep: 2 });
      setStep(2);
    } catch (error) {
      toast.error("Could not advance", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleFinish = async (skipResume: boolean) => {
    try {
      if (!skipResume && resumeFile) {
        await uploadResume.mutateAsync({ file: resumeFile, setAsPrimary });
      }
      await saveStep.mutateAsync({ onboardingStep: 3, onboardingComplete: true });
      setResumeFile(null);
      toast.success("You're all set!", "Welcome to MUJ Kite.");
      router.replace("/home");
      router.refresh();
    } catch (error) {
      toast.error("Could not finish onboarding", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  const handleRequestLogout = () => {
    if (hasUnsavedChanges) {
      setExitConfirmOpen(true);
      return;
    }
    logout.mutate();
  };

  const isBusy = saveStep.isPending || uploadResume.isPending;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-2.5 font-semibold">
            <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-primary text-sm font-bold text-primary-foreground">
              K
            </span>
            <span className="text-base tracking-tight">MUJ Kite · Setup</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Moon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
            <Button type="button" variant="ghost" size="sm" onClick={handleRequestLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Log out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-28 md:px-8 md:py-10">
        <div className="grid gap-8 md:grid-cols-[260px_1fr]">
          <aside aria-label="Onboarding steps">
            <Stepper steps={ONBOARDING_STEPS} currentStep={step} orientation="responsive" />
          </aside>

          <Card className="p-5 md:p-7">
            {step === 0 ? (
              <motion.form
                key="step-0"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                onSubmit={personalForm.handleSubmit(handlePersonalSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="mb-2">
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    Personal details
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Enter your official name, contact numbers, and date of birth.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onb-full-name">Full name</Label>
                  <Input
                    id="onb-full-name"
                    autoComplete="name"
                    placeholder="Enter your full name"
                    aria-invalid={personalForm.formState.errors.fullName ? "true" : undefined}
                    {...personalForm.register("fullName")}
                  />
                  {personalForm.formState.errors.fullName ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {personalForm.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-phone">Phone number</Label>
                    <Input
                      id="onb-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      placeholder="9876543210"
                      aria-invalid={personalForm.formState.errors.phone ? "true" : undefined}
                      {...personalForm.register("phone")}
                    />
                    {personalForm.formState.errors.phone ? (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {personalForm.formState.errors.phone.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="onb-whatsapp">WhatsApp number</Label>
                    <Input
                      id="onb-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      placeholder="9876543210"
                      disabled={sameAsPhone}
                      aria-invalid={
                        personalForm.formState.errors.whatsappNumber ? "true" : undefined
                      }
                      {...personalForm.register("whatsappNumber")}
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={sameAsPhone}
                        onChange={(e) => setSameAsPhone(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-border accent-primary"
                      />
                      <span>Same as phone number</span>
                    </label>
                    {personalForm.formState.errors.whatsappNumber ? (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {personalForm.formState.errors.whatsappNumber.message}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="onb-dob">Date of birth</Label>
                    <Input
                      id="onb-dob"
                      type="date"
                      autoComplete="bday"
                      aria-invalid={personalForm.formState.errors.dateOfBirth ? "true" : undefined}
                      {...personalForm.register("dateOfBirth")}
                    />
                    {personalForm.formState.errors.dateOfBirth ? (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {personalForm.formState.errors.dateOfBirth.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="onb-gender">Gender</Label>
                    <select
                      id="onb-gender"
                      className="flex min-h-11 w-full rounded-sm border border-border bg-surface px-3.5 py-2 text-[15px] text-foreground focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      {...personalForm.register("gender")}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onb-personal-email">Personal email (optional)</Label>
                  <Input
                    id="onb-personal-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="name@gmail.com"
                    aria-invalid={personalForm.formState.errors.personalEmail ? "true" : undefined}
                    {...personalForm.register("personalEmail")}
                  />
                  {personalForm.formState.errors.personalEmail ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {personalForm.formState.errors.personalEmail.message}
                    </p>
                  ) : null}
                </div>

                <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-md md:static md:flex md:justify-end md:border-0 md:bg-transparent md:p-0 md:pt-4">
                  <Button type="submit" size="lg" loading={isBusy} className="w-full md:w-auto">
                    Continue
                  </Button>
                </div>
              </motion.form>
            ) : null}

            {step === 1 ? (
              <motion.form
                key="step-1"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                onSubmit={linksForm.handleSubmit(handleLinksSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="mb-2 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">
                      Profiles &amp; links
                    </h1>
                    <Badge variant="neutral">Optional · Pending backend support</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Add your developer or portfolio links if you like, or skip straight to your
                    resume.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onb-linkedin">LinkedIn URL (optional)</Label>
                  <Input
                    id="onb-linkedin"
                    type="url"
                    placeholder="https://linkedin.com/in/your-handle"
                    aria-invalid={linksForm.formState.errors.linkedinUrl ? "true" : undefined}
                    {...linksForm.register("linkedinUrl")}
                  />
                  {linksForm.formState.errors.linkedinUrl ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {linksForm.formState.errors.linkedinUrl.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onb-github">GitHub URL (optional)</Label>
                  <Input
                    id="onb-github"
                    type="url"
                    placeholder="https://github.com/your-handle"
                    aria-invalid={linksForm.formState.errors.githubUrl ? "true" : undefined}
                    {...linksForm.register("githubUrl")}
                  />
                  {linksForm.formState.errors.githubUrl ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {linksForm.formState.errors.githubUrl.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="onb-portfolio">Portfolio URL (optional)</Label>
                  <Input
                    id="onb-portfolio"
                    type="url"
                    placeholder="https://your-site.dev"
                    aria-invalid={linksForm.formState.errors.portfolioUrl ? "true" : undefined}
                    {...linksForm.register("portfolioUrl")}
                  />
                  {linksForm.formState.errors.portfolioUrl ? (
                    <p role="alert" className="text-xs font-medium text-danger">
                      {linksForm.formState.errors.portfolioUrl.message}
                    </p>
                  ) : null}
                </div>

                <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-md md:static md:justify-between md:border-0 md:bg-transparent md:p-0 md:pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={isBusy}
                    onClick={() => setStep(0)}
                  >
                    Back
                  </Button>
                  <div className="flex flex-1 justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="lg"
                      disabled={isBusy}
                      onClick={() => void handleSkipLinks()}
                    >
                      Skip
                    </Button>
                    <Button type="submit" size="lg" loading={isBusy}>
                      Continue
                    </Button>
                  </div>
                </div>
              </motion.form>
            ) : null}

            {step === 2 ? (
              <motion.div
                key="step-2"
                variants={fadeUp}
                initial="hidden"
                animate="show"
                className="space-y-5"
              >
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-foreground">
                    Upload your resume
                  </h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add a PDF resume (up to 2 MB) to apply quickly when drives open.
                  </p>
                </div>

                <FileDropzone
                  file={resumeFile}
                  onFileChange={setResumeFile}
                  disabled={isBusy}
                />

                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={setAsPrimary}
                    onChange={(e) => setSetAsPrimary(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  <span>Set as primary resume</span>
                </label>

                {!resumeFile ? (
                  <div
                    role="note"
                    className="flex items-start gap-2.5 rounded-md border border-warning/35 bg-warning-soft p-3.5 text-xs text-warning-soft-foreground"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      You can skip this step for now, but applying to placement drives requires at
                      least one uploaded resume.
                    </span>
                  </div>
                ) : null}

                <div className="pb-safe fixed inset-x-0 bottom-0 z-30 flex flex-wrap gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-md md:static md:justify-between md:border-0 md:bg-transparent md:p-0 md:pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    disabled={isBusy}
                    onClick={() => setStep(1)}
                  >
                    Back
                  </Button>
                  <div className="flex flex-1 justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="lg"
                      disabled={isBusy}
                      onClick={() => handleFinish(true)}
                    >
                      Skip for now
                    </Button>
                    <Button
                      type="button"
                      size="lg"
                      loading={isBusy}
                      disabled={!resumeFile}
                      onClick={() => handleFinish(false)}
                    >
                      Finish setup
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </Card>
        </div>
      </main>

      <ConfirmDialog
        open={exitConfirmOpen}
        onOpenChange={setExitConfirmOpen}
        title="Leave onboarding?"
        description="You have unsaved changes on this step. Logging out now will discard them."
        confirmLabel="Log out anyway"
        variant="danger"
        onConfirm={() => {
          setExitConfirmOpen(false);
          logout.mutate();
        }}
      />
    </div>
  );
}
