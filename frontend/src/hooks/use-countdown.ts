"use client";

import { useCallback, useEffect, useState } from "react";

/** Manage a 1-second countdown timer (for OTP expiry, resend cooldown, 429 backoff). */
export function useCountdown(initialSeconds = 0) {
  const [seconds, setSeconds] = useState(Math.max(0, initialSeconds));

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setInterval(() => {
      setSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  const reset = useCallback((nextSeconds: number) => {
    setSeconds(Math.max(0, Math.floor(nextSeconds)));
  }, []);

  return {
    seconds,
    isActive: seconds > 0,
    reset,
  };
}
