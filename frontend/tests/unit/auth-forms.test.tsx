import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { http, HttpResponse } from "msw";
import { mockServer } from "@/mocks/server";
import { SignupForm } from "@/features/auth/components/SignupForm";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { ForgotPasswordEmailForm } from "@/features/auth/components/ForgotPasswordEmailForm";
import { ForgotPasswordVerifyForm } from "@/features/auth/components/ForgotPasswordVerifyForm";
import { ForgotPasswordNewForm } from "@/features/auth/components/ForgotPasswordNewForm";
import { useResetPasswordStore } from "@/features/auth/stores/reset-password-store";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
    refresh: refreshMock,
  }),
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/login",
}));

function renderAuth(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </QueryClientProvider>,
  );
}

describe("Phase 1 auth forms (realigned)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useResetPasswordStore.getState().clear();
  });

  it("handles SignupForm 200, 409 conflict, and 503 email failure states", async () => {
    const user = userEvent.setup();
    mockServer.use(
      http.post("/api/auth/signup", async ({ request }) => {
        const body = (await request.json()) as { email: string };
        if (body.email.startsWith("existing.")) {
          return HttpResponse.json({ message: "Already registered" }, { status: 409 });
        }
        if (body.email.startsWith("fail.")) {
          return HttpResponse.json({ message: "Failed to send password" }, { status: 503 });
        }
        return HttpResponse.json({ message: "Password sent successfully" }, { status: 200 });
      }),
    );

    renderAuth(<SignupForm />);

    const emailInput = screen.getByLabelText("MUJ Email (Student or Staff)");
    await user.type(emailInput, "invalid@gmail.com");
    await user.tab();
    expect(await screen.findByText(/Use your MUJ student email/i)).toBeInTheDocument();

    // 409 conflict
    await user.clear(emailInput);
    await user.type(emailInput, "existing.2412345678@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: /Send password to my email/i }));
    expect(await screen.findByText(/This email is already registered/i)).toBeInTheDocument();

    // 503 failure
    await user.clear(emailInput);
    await user.type(emailInput, "fail.2412345678@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: /Send password to my email/i }));
    expect(await screen.findByText(/We couldn't send the email/i)).toBeInTheDocument();

    // 200 success
    await user.clear(emailInput);
    await user.type(emailInput, "fresh.2412345678@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: /Send password to my email/i }));
    expect(await screen.findByRole("heading", { name: /Check your inbox/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resend in/i })).toBeDisabled();
  });

  it("handles LoginForm @jaipur.manipal.edu domain, 400/401 invalid credentials, 429 countdown, and routing", async () => {
    const user = userEvent.setup();
    mockServer.use(
      http.post("/api/auth/login", async ({ request }) => {
        const body = (await request.json()) as { email: string; password: string };
        if (body.email === "rate@muj.manipal.edu") {
          return HttpResponse.json(
            { message: "Too many attempts", requestId: "req-429" },
            { status: 429, headers: { "Retry-After": "15" } },
          );
        }
        if (body.password === "bad400") {
          return HttpResponse.json({ message: "Bad request", requestId: "req-400" }, { status: 400 });
        }
        if (body.password !== "Demo@12345") {
          return HttpResponse.json(
            { message: "Invalid email or password", requestId: "req-401" },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          user: {
            id: "TPO0000001",
            email: body.email,
            role: body.email.endsWith("@jaipur.manipal.edu") ? "tpo" : "student",
            fullName: "Placement TPO",
            mustChangePassword: false,
            onboardingStep: 3,
            onboardingComplete: true,
          },
        });
      }),
    );

    const { unmount } = renderAuth(<LoginForm />);

    // 400 shows generic invalid-credentials message
    await user.type(screen.getByLabelText("Email"), "tpo@jaipur.manipal.edu");
    await user.type(screen.getByLabelText("Password"), "bad400");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();

    // 429 countdown
    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "rate@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText(/Too many attempts/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try again in/i })).toBeDisabled();

    unmount();

    // @jaipur.manipal.edu TPO login succeeds
    renderAuth(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "tpo@jaipur.manipal.edu");
    await user.type(screen.getByLabelText("Password"), "Demo@12345");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/admin/dashboard"));
  });

  it("keeps Verify button disabled for 6-digit OTP and submits on 7 digits", async () => {
    const user = userEvent.setup();
    useResetPasswordStore.getState().setEmail("demo.2400000001@muj.manipal.edu");
    mockServer.use(
      http.post("/api/auth/validate", async () => {
        return HttpResponse.json({ message: "OTP validated successfully" });
      }),
    );

    renderAuth(<ForgotPasswordVerifyForm />);
    await user.click(screen.getByLabelText("Digit 1 of 7"));
    await user.paste("123456");
    expect(screen.getByRole("button", { name: "Verify code" })).toBeDisabled();

    await user.type(screen.getByLabelText("Digit 7 of 7"), "7");
    expect(screen.getByRole("button", { name: "Verify code" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Verify code" }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/forgot-password/new"));
  });

  it("treats 500 on resetpw and newpw as retryable errors on the same step", async () => {
    const user = userEvent.setup();
    let resetAttempts = 0;
    mockServer.use(
      http.post("/api/auth/resetpw", async () => {
        resetAttempts += 1;
        if (resetAttempts === 1) {
          return HttpResponse.json({ message: "Server error" }, { status: 500 });
        }
        return HttpResponse.json({ message: "OTP sent" }, { status: 200 });
      }),
      http.post("/api/auth/newpw", async () => {
        return HttpResponse.json({ message: "Server error" }, { status: 500 });
      }),
    );

    const step1 = renderAuth(<ForgotPasswordEmailForm />);
    await user.type(screen.getByLabelText("MUJ Email"), "demo.2400000001@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));
    expect(await screen.findByText("Something went wrong, try again.")).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();

    // Retry succeeds cleanly
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/forgot-password/verify"));
    step1.unmount();

    useResetPasswordStore.getState().setEmail("demo.2400000001@muj.manipal.edu");
    useResetPasswordStore.getState().setOtp("1234567");
    renderAuth(<ForgotPasswordNewForm />);
    await user.type(screen.getByLabelText("New password"), "StrongPass@2026");
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass@2026");
    await user.click(screen.getByRole("button", { name: /Save new password/i }));
    expect(await screen.findByText("Something went wrong, try again.")).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalledWith("/login");
  });

  it("validates 7-digit OTP and treats resetpw/newpw 500 as retryable error", async () => {
    const user = userEvent.setup();
    mockServer.use(
      http.post("/api/auth/resetpw", async () => {
        return HttpResponse.json({ message: "Server error" }, { status: 500 });
      }),
      http.post("/api/auth/validate", async ({ request }) => {
        const body = (await request.json()) as { otp: string };
        if (body.otp !== "1234567") {
          return HttpResponse.json({ message: "Invalid OTP", requestId: "req-otp" }, { status: 400 });
        }
        return HttpResponse.json({ message: "OTP validated successfully" });
      }),
      http.post("/api/auth/newpw", async () => {
        return HttpResponse.json({ message: "Server error" }, { status: 500 });
      }),
    );

    // Step 1 500 error stays on page and is retryable
    const step1 = renderAuth(<ForgotPasswordEmailForm />);
    await user.type(screen.getByLabelText("MUJ Email"), "demo.2400000001@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: /Send verification code/i }));
    expect(await screen.findByText("Something went wrong, try again.")).toBeInTheDocument();
    expect(pushMock).not.toHaveBeenCalled();
    step1.unmount();

    // Step 2 7-digit OTP
    useResetPasswordStore.getState().setEmail("demo.2400000001@muj.manipal.edu");
    const step2 = renderAuth(<ForgotPasswordVerifyForm />);
    await user.click(screen.getByLabelText("Digit 1 of 7"));
    await user.paste("0000000");
    await user.click(screen.getByRole("button", { name: "Verify code" }));
    expect(await screen.findByText("Invalid OTP")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Digit 1 of 7"));
    await user.paste("1234567");
    await user.click(screen.getByRole("button", { name: "Verify code" }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/forgot-password/new"));
    step2.unmount();

    // Step 3 500 error stays on page and never claims success
    useResetPasswordStore.getState().setOtp("1234567");
    renderAuth(<ForgotPasswordNewForm />);
    await user.type(screen.getByLabelText("New password"), "StrongPass@2026");
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass@2026");
    await user.click(screen.getByRole("button", { name: /Save new password/i }));
    expect(await screen.findByText("Something went wrong, try again.")).toBeInTheDocument();
    expect(replaceMock).not.toHaveBeenCalledWith("/login");
  });
});
