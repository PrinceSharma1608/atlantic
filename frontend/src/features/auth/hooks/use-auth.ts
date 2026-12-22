"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { authFetch } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";
import { qk } from "@/lib/api/queryKeys";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";
import type { User } from "@/types/domain";

const PW_CHALLENGE_STORAGE_KEY = "atlantic_pw_challenge";
const ROLE_SELECTION_STORAGE_KEY = "atlantic_role_selection";

export interface PasswordChallengeState {
  token: string;
  expiresIn: number;
  role: "student" | "tpo";
}

export interface RoleSelectionState {
  token: string;
  availableRoles: string[];
  expiresIn: number;
}

export function getStoredRoleSelection(): RoleSelectionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ROLE_SELECTION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoleSelectionState>;
    if (!parsed.token) return null;
    return {
      token: parsed.token,
      availableRoles: Array.isArray(parsed.availableRoles) ? parsed.availableRoles : ["TPO", "HOD"],
      expiresIn: parsed.expiresIn ?? 600,
    };
  } catch {
    return null;
  }
}

export function clearStoredRoleSelection(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(ROLE_SELECTION_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function getStoredPasswordChallenge(): PasswordChallengeState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PW_CHALLENGE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PasswordChallengeState>;
    if (!parsed.token) return null;
    return {
      token: parsed.token,
      expiresIn: parsed.expiresIn ?? 600,
      role: parsed.role === "tpo" ? "tpo" : "student",
    };
  } catch {
    return null;
  }
}

export function clearStoredPasswordChallenge(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PW_CHALLENGE_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

interface SessionResponse {
  user?: User;
  passwordChangeRequired?: boolean;
  passwordChangeToken?: string;
  roleSelectionRequired?: boolean;
  roleSelectionToken?: string;
  availableRoles?: string[];
  expiresIn?: number;
  role?: "student" | "tpo";
}

/** Query the current authenticated user from `/api/auth/session`. */
export function useSession(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      const data = await authFetch<{ user: User }>("/session");
      return data.user;
    },
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Authenticate with email & password via `/api/auth/login` (sets httpOnly cookie or returns first-login challenge). */
export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { email: string; password: string }) => {
      const data = await authFetch<SessionResponse>("/login", {
        method: "POST",
        body: input,
      });
      return data;
    },
    onSuccess: (data) => {
      if (data.passwordChangeRequired && data.passwordChangeToken && typeof window !== "undefined") {
        window.sessionStorage.setItem(
          PW_CHALLENGE_STORAGE_KEY,
          JSON.stringify({
            token: data.passwordChangeToken,
            expiresIn: data.expiresIn ?? 600,
            role: data.role ?? "student",
          }),
        );
        return;
      }
      if (data.roleSelectionRequired && data.roleSelectionToken && typeof window !== "undefined") {
        window.sessionStorage.setItem(
          ROLE_SELECTION_STORAGE_KEY,
          JSON.stringify({
            token: data.roleSelectionToken,
            availableRoles: data.availableRoles ?? ["TPO", "HOD"],
            expiresIn: data.expiresIn ?? 600,
          }),
        );
        return;
      }
      if (data.user) {
        clearStoredPasswordChallenge();
        clearStoredRoleSelection();
        queryClient.setQueryData(qk.me, data.user);
      }
    },
  });
}

/** Register with MUJ student or Jaipur staff email (`POST /accounts/signup/` via BFF). */
export function useSignupMutation() {
  return useMutation({
    mutationFn: (input: { email: string; name?: string }) =>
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

/** Change password in either Mode A (first-login challenge token) or Mode B (authenticated current password). */
export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | { passwordChangeToken: string; newPassword: string }
        | { currentPassword: string; newPassword: string },
    ) =>
      authFetch<{
        message: string;
        user?: User;
        roleSelectionRequired?: boolean;
        roleSelectionToken?: string;
        availableRoles?: string[];
        expiresIn?: number;
      }>("/change-password", {
        method: "POST",
        body: input,
      }),
    onSuccess: async (data) => {
      clearStoredPasswordChallenge();
      if (data.roleSelectionRequired && data.roleSelectionToken && typeof window !== "undefined") {
        window.sessionStorage.setItem(
          ROLE_SELECTION_STORAGE_KEY,
          JSON.stringify({
            token: data.roleSelectionToken,
            availableRoles: data.availableRoles ?? ["TPO", "HOD"],
            expiresIn: data.expiresIn ?? 600,
          }),
        );
        return;
      }
      if (data.user) {
        queryClient.setQueryData(qk.me, data.user);
      } else {
        await queryClient.invalidateQueries({ queryKey: qk.me });
      }
    },
  });
}

/** Complete staff role selection (`POST /api/accounts/select-role/` via BFF). */
export function useSelectRoleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { roleSelectionToken: string; role: string }) =>
      authFetch<{ user: User }>("/select-role", {
        method: "POST",
        body: input,
      }),
    onSuccess: (data) => {
      clearStoredRoleSelection();
      queryClient.setQueryData(qk.me, data.user);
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
