import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Briefcase } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { OtpInput } from "@/components/ui/OtpInput";
import { PasswordField } from "@/components/ui/PasswordField";

function renderWithMotion(ui: React.ReactNode) {
  return render(<MotionConfig reducedMotion="always">{ui}</MotionConfig>);
}

describe("shared Phase 0 components", () => {
  it("toggles password visibility and displays strength meter", async () => {
    const user = userEvent.setup();
    renderWithMotion(
      <PasswordField
        id="pw"
        label="Password"
        value="Demo@12345"
        onChange={() => {}}
        showStrength
      />,
    );

    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(screen.getByText(/Strength:/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("handles 7-digit OTP paste", async () => {
    const user = userEvent.setup();
    const handleChange = vi.fn();
    renderWithMotion(<OtpInput value="" onChange={handleChange} />);

    const firstBox = screen.getByLabelText("Digit 1 of 7");
    await user.click(firstBox);
    await user.paste("4829103");

    expect(handleChange).toHaveBeenCalledWith("4829103");
  });

  it("renders EmptyState action and ErrorState retry + requestId", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onRetry = vi.fn();

    renderWithMotion(
      <>
        <EmptyState
          icon={Briefcase}
          title="No drives"
          description="Check back soon."
          action={{ label: "Browse", onClick: onAction }}
        />
        <ErrorState message="Failed to load" requestId="req_123" onRetry={onRetry} />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Browse" }));
    expect(onAction).toHaveBeenCalledTimes(1);

    expect(screen.getByText("Ref: req_123")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
