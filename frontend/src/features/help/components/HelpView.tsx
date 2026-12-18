"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import * as Accordion from "@radix-ui/react-accordion";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, ChevronDown, HelpCircle, LifeBuoy, Send } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { ComingSoonState } from "@/components/feedback/ComingSoonState";
import { toast } from "@/components/feedback/toaster";
import { capabilities } from "@/lib/config/capabilities";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSupportRequestMutation } from "@/features/profile/hooks/use-profile";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils/cn";
import { supportRequestSchema } from "@/lib/validation/schemas";
import type { SupportCategory } from "@/types/domain";

type SupportValues = z.infer<typeof supportRequestSchema>;

const CATEGORY_OPTIONS: Array<{
  value: SupportCategory;
  label: string;
  hint: string;
}> = [
  {
    value: "academic_correction",
    label: "Academic correction",
    hint: "CGPA, SGPA, backlogs, or 10th/12th marks uploaded by T&P.",
  },
  {
    value: "account",
    label: "Account & sign-in",
    hint: "Email verification, OTP reset, or registration number mismatch.",
  },
  {
    value: "other",
    label: "Drives & other queries",
    hint: "Drive eligibility rules, offer response timeline, or general help.",
  },
];

const FAQ_ITEMS = [
  {
    id: "cgpa-correction",
    question: "How do I correct my CGPA, SGPA, or active backlogs?",
    answer:
      "Academic metrics are read-only and synced directly from University ERP records by the Placement Cell. Select Academic correction above, include the semester and exact discrepancy, and attach your ERP grade sheet reference.",
  },
  {
    id: "resume-verification",
    question: "Why can I not apply before my primary resume or profile is verified?",
    answer:
      "Recruiters verify academic eligibility and resume authenticity from verified student profiles. Once your profile status shows Verified and a primary PDF resume passes checks, eligible drives unlock automatically.",
  },
  {
    id: "offer-policy",
    question: "What happens after I accept a placement offer?",
    answer:
      "Accepting an offer notifies the Placement Cell immediately and updates your placement status according to the single-offer / dream-upgrade policy in effect for your cycle.",
  },
  {
    id: "otp-attempts",
    question: "My 7-digit password reset code expired or failed. What should I do?",
    answer:
      "Reset OTP codes remain valid for 5 minutes and allow up to 5 attempts. Use Resend code on the verification screen, or send an Account & sign-in request here if mail delivery is delayed.",
  },
] as const;

interface SubmittedTicket {
  category: SupportCategory;
  subject: string;
  requestRef: string;
}

function parseCategory(raw: string | null): SupportCategory {
  if (raw === "academic_correction" || raw === "account" || raw === "other") {
    return raw;
  }
  return "academic_correction";
}

/** Student help center with query-param prefill, sticky mobile bar above BottomNav, and FAQ accordion. */
export function HelpView() {
  if (!capabilities.mockModules) {
    return (
      <div className="space-y-6">
        <PageHeader title="Help & Support" description="Contact the Placement Cell" />
        <ComingSoonState
          title="Support tickets are coming soon"
          description="In-portal support ticket submission will open soon. Please contact the MUJ Placement Cell directly for urgent corrections."
        />
      </div>
    );
  }
  return <HelpViewInner />;
}

function HelpViewInner() {
  const searchParams = useSearchParams();
  const submitRequest = useSupportRequestMutation();
  const [submittedTickets, setSubmittedTickets] = useState<SubmittedTicket[]>([]);

  const initialCategory = parseCategory(searchParams.get("category"));
  const initialSubject = useMemo(
    () => (searchParams.get("subject") ?? "").slice(0, 120),
    [searchParams]
  );

  const {
    register,
    control,
    setValue,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SupportValues>({
    resolver: zodResolver(supportRequestSchema),
    defaultValues: {
      category: initialCategory,
      subject: initialSubject,
      message: "",
    },
  });

  const selectedCategory = useWatch({ control, name: "category" });

  useEffect(() => {
    const paramCategory = searchParams.get("category");
    const paramSubject = searchParams.get("subject");
    if (paramCategory || paramSubject) {
      reset({
        category: parseCategory(paramCategory),
        subject: (paramSubject ?? "").slice(0, 120),
        message: "",
      });
    }
  }, [searchParams, reset]);

  const onSubmit = async (values: SupportValues) => {
    try {
      const response = await submitRequest.mutateAsync(values);
      toast.success(
        "Support request submitted",
        `Ticket reference #${response.id} sent to the Placement Cell.`,
      );
      setSubmittedTickets((prev) => [
        {
          category: values.category,
          subject: values.subject,
          requestRef: `#${response.id}`,
        },
        ...prev,
      ]);
      reset({
        category: values.category,
        subject: "",
        message: "",
      });
    } catch (error) {
      toast.error("Could not send support request", {
        description: isApiError(error) ? error.message : undefined,
        requestId: isApiError(error) ? error.requestId : undefined,
      });
    }
  };

  return (
    <div className="space-y-6 pb-28 md:pb-0">
      <PageHeader
        title="Help & support"
        description="Send a correction or support ticket to the MUJ Placement Cell, or browse common questions."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <LifeBuoy className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Raise a request</span>
              </CardTitle>
              <CardDescription>
                Include your registration number or semester details if asking about academic records.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                id="help-support-form"
                onSubmit={(event) => void handleSubmit(onSubmit)(event)}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-2">
                  <Label id="help-category-label">Category</Label>
                  <div
                    role="radiogroup"
                    aria-labelledby="help-category-label"
                    className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                  >
                    {CATEGORY_OPTIONS.map((option) => {
                      const checked = selectedCategory === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={checked}
                          onClick={() =>
                            setValue("category", option.value, { shouldValidate: true })
                          }
                          className={cn(
                            "flex min-h-[44px] flex-col items-start justify-center rounded-sm border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            checked
                              ? "border-primary bg-primary-soft text-foreground"
                              : "border-border bg-surface text-foreground hover:bg-muted/60"
                          )}
                        >
                          <span className="text-sm font-medium">{option.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {
                      CATEGORY_OPTIONS.find((item) => item.value === selectedCategory)
                        ?.hint
                    }
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="help-subject">Subject</Label>
                  <Input
                    id="help-subject"
                    placeholder="e.g. Correction request: Semester 5 SGPA"
                    aria-invalid={Boolean(errors.subject)}
                    {...register("subject")}
                  />
                  {errors.subject ? (
                    <p className="text-xs text-danger">{errors.subject.message}</p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="help-message">Details</Label>
                  <textarea
                    id="help-message"
                    rows={5}
                    placeholder="Describe what looks incorrect or what assistance you need..."
                    aria-invalid={Boolean(errors.message)}
                    className={cn(
                      "flex w-full rounded-sm border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                      errors.message && "border-danger focus-visible:ring-danger"
                    )}
                    {...register("message")}
                  />
                  {errors.message ? (
                    <p className="text-xs text-danger">{errors.message.message}</p>
                  ) : null}
                </div>

                <div className="hidden justify-end md:flex">
                  <Button type="submit" loading={submitRequest.isPending}>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Send support request</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {submittedTickets.length > 0 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Submitted in this session</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {submittedTickets.map((ticket, index) => (
                  <div
                    key={`${ticket.requestRef}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-muted/40 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                      <span className="font-medium text-foreground">{ticket.subject}</span>
                    </div>
                    <Badge variant="neutral">Ref: {ticket.requestRef}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <HelpCircle className="h-5 w-5 text-primary" aria-hidden="true" />
                <span>Frequently asked questions</span>
              </CardTitle>
              <CardDescription>Quick answers before you raise a ticket.</CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion.Root type="single" collapsible className="divide-y divide-border">
                {FAQ_ITEMS.map((item) => (
                  <Accordion.Item key={item.id} value={item.id} className="py-2 first:pt-0 last:pb-0">
                    <Accordion.Header>
                      <Accordion.Trigger className="group flex min-h-[44px] w-full items-center justify-between gap-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span>{item.question}</span>
                        <ChevronDown
                          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180"
                          aria-hidden="true"
                        />
                      </Accordion.Trigger>
                    </Accordion.Header>
                    <Accordion.Content className="pb-3 text-sm leading-relaxed text-muted-foreground">
                      {item.answer}
                    </Accordion.Content>
                  </Accordion.Item>
                ))}
              </Accordion.Root>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky mobile submit bar positioned cleanly above BottomNav */}
      <div
        data-testid="help-mobile-sticky-bar"
        className="fixed inset-x-0 bottom-[58px] z-30 border-t border-border bg-surface/95 px-4 py-3 pb-safe backdrop-blur md:hidden"
      >
        <Button
          type="submit"
          form="help-support-form"
          className="w-full"
          loading={submitRequest.isPending}
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>Send support request</span>
        </Button>
      </div>
    </div>
  );
}
