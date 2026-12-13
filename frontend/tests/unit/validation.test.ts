import { describe, expect, it } from "vitest";
import { emailSchema, loginEmailSchema, STUDENT_EMAIL_REGEX } from "@/lib/validation/email";
import { otpSchema, passwordSchema } from "@/lib/validation/password";
import { linksSchema, personalDetailsSchema, resumeFileSchema } from "@/lib/validation/schemas";

describe("email validation", () => {
  it("accepts valid MUJ 24XXXXXXXX student emails on signup", () => {
    expect(STUDENT_EMAIL_REGEX.test("demo.2400000001@muj.manipal.edu")).toBe(true);
    expect(emailSchema.parse("  Prince.2427030565@MUJ.MANIPAL.EDU ")).toBe(
      "prince.2427030565@muj.manipal.edu",
    );
  });

  it("rejects non-MUJ domains or invalid roll formats on signup while allowing jaipur.manipal.edu on login", () => {
    expect(emailSchema.safeParse("prince@gmail.com").success).toBe(false);
    expect(emailSchema.safeParse("prince.2312345678@muj.manipal.edu").success).toBe(false);
    expect(emailSchema.safeParse("tpo@jaipur.manipal.edu").success).toBe(false);

    expect(loginEmailSchema.safeParse("tpo@jaipur.manipal.edu").success).toBe(true);
    expect(loginEmailSchema.safeParse("demo.2400000001@muj.manipal.edu").success).toBe(true);
  });
});

describe("password & 7-digit OTP validation", () => {
  it("requires 10 chars, upper, lower, and digit", () => {
    expect(passwordSchema.safeParse("Demo@12345").success).toBe(true);
    expect(passwordSchema.safeParse("short1A").success).toBe(false);
    expect(passwordSchema.safeParse("alllowercase123").success).toBe(false);
    expect(passwordSchema.safeParse("ALLUPPERCASE123").success).toBe(false);
    expect(passwordSchema.safeParse("NoDigitsHereAtAll").success).toBe(false);
  });

  it("accepts 7-digit numeric OTP and rejects 6-digit OTP", () => {
    expect(otpSchema.safeParse("1234567").success).toBe(true);
    expect(otpSchema.safeParse("123456").success).toBe(false);
    expect(otpSchema.safeParse("123456a").success).toBe(false);
  });

  it("rejects empty full name during onboarding step 1", () => {
    expect(
      personalDetailsSchema.safeParse({
        fullName: "",
        gender: "male",
        phone: "9876543210",
        whatsappNumber: "9876543210",
        dateOfBirth: "2006-05-14",
      }).success,
    ).toBe(false);
  });
});

describe("onboarding schemas", () => {
  it("validates personal details with whatsapp and DOB, plus https-only optional links", () => {
    expect(
      personalDetailsSchema.safeParse({
        fullName: "Prince Sharma",
        gender: "male",
        phone: "9876543210",
        whatsappNumber: "9876543210",
        dateOfBirth: "2006-05-14",
        personalEmail: "",
      }).success,
    ).toBe(true);

    expect(
      linksSchema.safeParse({
        linkedinUrl: "https://linkedin.com/in/prince",
        githubUrl: "",
        portfolioUrl: "http://insecure.example.com",
      }).success,
    ).toBe(false);
  });

  it("validates PDF type and 2 MB limit on resumes", () => {
    const validPdf = new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" });
    expect(resumeFileSchema.safeParse(validPdf).success).toBe(true);

    const txtFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    expect(resumeFileSchema.safeParse(txtFile).success).toBe(false);

    const oversized = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "huge.pdf", {
      type: "application/pdf",
    });
    expect(resumeFileSchema.safeParse(oversized).success).toBe(false);
  });
});
