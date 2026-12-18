"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { apiFetch, authFetch } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { qk } from "@/lib/api/queryKeys";
import { API_ROUTES } from "@/lib/api/routes";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";
import type { User } from "@/types/domain";

interface SessionResponse {
  user: User;
}

/** Query the current authenticated user from `/api/auth/session`. */
export function useSession(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      const data = await authFetch<SessionResponse>("/session");
      return data.user;
    },
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Authenticate with email & password via `/api/auth/login` (sets httpOnly cookie). */
export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const data = await authFetch<SessionResponse>("/login", {
        method: "POST",
        body: input,
      });
      return data.user;
    },
    onSuccess: (user) => {
      queryClient.setQueryData(qk.me, user);
    },
  });
}

/** Register with MUJ student email (`POST /accounts/signup/` via BFF). */
export function useSignupMutation() {
  return useMutation({
    mutationFn: (input: { email: string }) =>
      authFetch<{ message: string }>("/signup", {
        method: "POST",
        body: input,
      }),
  });
}

/** Request a password-reset OTP (`POST /accounts/resetpw/` via BFF). */
export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: (input: { email: string }) =>
      authFetch<{ message: string }>("/resetpw", {
        method: "POST",
        body: input,
      }),
  });
}

/** Validate a 6-digit password-reset OTP (`POST /accounts/validate/` via BFF). */
export function useValidateOtpMutation() {
  return useMutation({
    mutationFn: (input: { email: string; otp: string }) =>
      authFetch<{ message: string }>("/validate", {
        method: "POST",
        body: input,
      }),
  });
}

/** Complete password reset (`POST /accounts/newpw/` via BFF). */
export function useNewPasswordMutation() {
  return useMutation({
    mutationFn: (input: { email: string; otp: string; newPassword: string }) =>
      authFetch<{ message: string }>("/newpw", {
        method: "POST",
        body: input,
      }),
  });
}

/** Change password for authenticated users (`POST /accounts/change-password/` via proxy). */
export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      apiFetch<{ message: string }>(API_ROUTES.accounts.changePassword, {
        method: "POST",
        body: input,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.me });
    },
  });
}

/** Clear session cookie, wipe React Query & in-memory auth state, and redirect to `/login`. */
export function useLogoutMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const clearReset = useResetPasswordStore((s) => s.clear);

  return useMutation({
    mutationFn: () => authFetch<{ ok: boolean }>("/logout", { method: "POST" }),
    onSettled: () => {
      queryClient.clear();
      clearReset();
      router.replace("/login");
      router.refresh();
    },
  });
}

export { isApiError };
