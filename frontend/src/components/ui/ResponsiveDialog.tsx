"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { scaleIn, slideUp } from "@/components/motion/variants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils/cn";

export interface ResponsiveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClassName?: string;
}

/**
 * Centered modal dialog on >= md screens, bottom sheet with drag handle on < md.
 * Uses Radix Dialog for focus trapping and AnimatePresence for mount/exit motion.
 */
export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  maxWidthClassName = "md:max-w-lg",
}: ResponsiveDialogProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)", true);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px]"
              />
            </DialogPrimitive.Overlay>

            <DialogPrimitive.Content asChild forceMount>
              {isDesktop ? (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
                  <motion.div
                    variants={scaleIn}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                    className={cn(
                      "pointer-events-auto relative w-full rounded-lg border border-border bg-surface p-6 shadow-elevated focus:outline-none",
                      maxWidthClassName,
                    )}
                  >
                    <div className="mb-4 flex items-start justify-between gap-4">
                      <div>
                        <DialogPrimitive.Title className="text-lg leading-6 font-semibold text-foreground">
                          {title}
                        </DialogPrimitive.Title>
                        {description ? (
                          <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                            {description}
                          </DialogPrimitive.Description>
                        ) : null}
                      </div>
                      <DialogPrimitive.Close
                        aria-label="Close dialog"
                        className="-mt-1 -mr-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </DialogPrimitive.Close>
                    </div>

                    <div className="max-h-[70dvh] overflow-y-auto pr-1">{children}</div>

                    {footer ? (
                      <div className="mt-6 flex items-center justify-end gap-2 border-t border-border pt-4">
                        {footer}
                      </div>
                    ) : null}
                  </motion.div>
                </div>
              ) : (
                <div className="fixed inset-x-0 bottom-0 z-50 pointer-events-none">
                  <motion.div
                    variants={slideUp}
                    initial="hidden"
                    animate="show"
                    exit="exit"
                    className="pb-safe pointer-events-auto relative w-full rounded-t-lg border-t border-border bg-surface px-4 pt-3 pb-5 shadow-elevated focus:outline-none"
                  >
                    <div
                      className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border"
                      aria-hidden="true"
                    />
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div>
                        <DialogPrimitive.Title className="text-base leading-6 font-semibold text-foreground">
                          {title}
                        </DialogPrimitive.Title>
                        {description ? (
                          <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
                            {description}
                          </DialogPrimitive.Description>
                        ) : null}
                      </div>
                      <DialogPrimitive.Close
                        aria-label="Close sheet"
                        className="-mt-1 -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </DialogPrimitive.Close>
                    </div>

                    <div className="max-h-[65dvh] overflow-y-auto">{children}</div>

                    {footer ? (
                      <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 [&>*]:w-full">
                        {footer}
                      </div>
                    ) : null}
                  </motion.div>
                </div>
              )}
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
