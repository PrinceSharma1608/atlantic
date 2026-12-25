"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LazyMotion, MotionConfig } from "framer-motion";
import { ThemeProvider } from "@/components/providers/theme-provider";

const Toaster = dynamic(
  () => import("@/components/feedback/toaster").then((mod) => mod.Toaster),
  { ssr: false },
);

const loadMotionFeatures = () => import("framer-motion").then((mod) => mod.domAnimation);

function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: number }).status;
    if ((status >= 400 && status < 500) || status === 503 || status === 504) return false;
  }
  return true;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 45_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: shouldRetry,
          },
          mutations: {
            retry: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={loadMotionFeatures}>
        <MotionConfig reducedMotion="user">
          <ThemeProvider>
            {children}
            <Toaster />
          </ThemeProvider>
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  );
}
