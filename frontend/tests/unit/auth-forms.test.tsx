import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { http, HttpResponse } from "msw";
import { mockServer } from "@/mocks/server";
import { SignupForm } from "@/features/auth/components/SignupForm";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { ForgotPasswordVerifyForm } from "@/features/auth/components/ForgotPasswordVerifyForm";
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

describe("Phase 1 auth forms", () => {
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

    const emailInput = screen.getByLabelText("MUJ Student Email");
    await user.type(emailInput, "invalid@gmail.com");
    await user.tab();
    expect(await screen.findByText(/Use your MUJ email/i)).toBeInTheDocument();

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

  it("handles LoginForm generic 401, 429 countdown, and post-login routing", async () => {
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
        if (body.password !== "Demo@12345") {
          return HttpResponse.json(
            { message: "Invalid email or password", requestId: "req-401" },
            { status: 401 },
          );
        }
        return HttpResponse.json({
          user: {
            id: 1,
            email: body.email,
            role: "student",
            fullName: "Prince Sharma",
            mustChangePassword: false,
            onboardingStep: 3,
            onboardingComplete: true,
          },
        });
      }),
    );

    const { unmount } = renderAuth(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "demo.2400000001@muj.manipal.edu");
    await user.type(screen.getByLabelText("Password"), "WrongPass");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Email"));
    await user.type(screen.getByLabelText("Email"), "rate@muj.manipal.edu");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText(/Too many attempts/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Try again in/i })).toBeDisabled();

    unmount();

    // Verify clean login redirects to /home
    renderAuth(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "demo.2400000001@muj.manipal.edu");
    await user.type(screen.getByLabelText("Password"), "Demo@12345");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/home"));
  });

  it("validates OTP in ForgotPasswordVerifyForm using in-memory store", async () => {
    const user = userEvent.setup();
    useResetPasswordStore.getState().setEmail("demo.2400000001@muj.manipal.edu");

    mockServer.use(
      http.post("/api/auth/validate", async ({ request }) => {
        const body = (await request.json()) as { otp: string };
        if (body.otp !== "123456") {
          return HttpResponse.json({ message: "Invalid OTP", requestId: "req-otp" }, { status: 400 });
        }
        return HttpResponse.json({ message: "OTP validated successfully" });
      }),
    );

    renderAuth(<ForgotPasswordVerifyForm />);

    await user.click(screen.getByLabelText("Digit 1 of 6"));
    await user.paste("000000");
    await user.click(screen.getByRole("button", { name: "Verify code" }));
    expect(await screen.findByText("Invalid OTP")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Digit 1 of 6"));
    await user.paste("123456");
    await user.click(screen.getByRole("button", { name: "Verify code" }));
    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/forgot-password/new"));
    expect(useResetPasswordStore.getState().otp).toBe("123456");
  });
});
