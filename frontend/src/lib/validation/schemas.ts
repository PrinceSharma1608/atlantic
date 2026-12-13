import { z } from "zod";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";

const optionalHttpsUrl = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Enter a valid https:// URL" },
  );

const phoneRegex = /^[6-9]\d{9}$/;

export const personalDetailsSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name"),
  gender: z.enum(["male", "female", "other", "prefer_not_to_say"], {
    message: "Select your gender",
  }),
  phone: z.string().trim().regex(phoneRegex, "Enter a valid 10-digit Indian mobile number"),
  whatsappNumber: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid 10-digit WhatsApp number"),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
    .refine((val) => {
      const parsed = new Date(val);
      return !Number.isNaN(parsed.getTime()) && parsed < new Date();
    }, "Date of birth must be in the past"),
  personalEmail: z.string().trim().email("Enter a valid personal email").optional().or(z.literal("")),
});

export const linksSchema = z.object({
  linkedinUrl: optionalHttpsUrl,
  githubUrl: optionalHttpsUrl,
  portfolioUrl: optionalHttpsUrl,
});

export const resumeFileSchema = z
  .instanceof(File, { message: "Select a PDF file" })
  .refine(
    (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
    "Only PDF files are supported",
  )
  .refine((f) => f.size <= MAX_RESUME_BYTES, "Resume must be 2 MB or smaller");

export const supportRequestSchema = z.object({
  category: z.enum(["academic_correction", "account", "other"]),
  subject: z.string().trim().min(5, "Enter a short subject (at least 5 characters)").max(120),
  message: z.string().trim().min(15, "Describe the issue in at least 15 characters").max(2000),
});
