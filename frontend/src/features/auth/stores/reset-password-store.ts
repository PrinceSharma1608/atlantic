"use client";

import { create } from "zustand";
import { OTP_TTL_SECONDS } from "@/lib/config/constants";

interface ResetPasswordMemoryState {
  email: string;
  otp: string;
  expiresAtMs: number;
  setEmail: (email: string) => void;
  setOtp: (otp: string) => void;
  refreshExpiry: () => void;
  clear: () => void;
}

/**
 * Ephemeral in-memory store for the 3-step password reset flow.
 * Intentionally NOT persisted to storage or URL per 08-SECURITY.md.
 */
export const useResetPasswordStore = create<ResetPasswordMemoryState>((set) => ({
  email: "",
  otp: "",
  expiresAtMs: 0,
  setEmail: (email) =>
    set({
      email,
      otp: "",
      expiresAtMs: Date.now() + OTP_TTL_SECONDS * 1000,
    }),
  setOtp: (otp) => set({ otp }),
  refreshExpiry: () =>
    set({
      expiresAtMs: Date.now() + OTP_TTL_SECONDS * 1000,
    }),
  clear: () => set({ email: "", otp: "", expiresAtMs: 0 }),
}));
