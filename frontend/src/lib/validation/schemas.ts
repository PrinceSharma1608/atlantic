import { z } from "zod";
import { MAX_RESUME_BYTES } from "@/lib/config/constants";

const phoneRegex = /^[6-9]\d{9}$/;
const aadhaarRegex = /^[2-9]\d{11}$/;
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const twoDecimalRegex = /^\d+(?:\.\d{1,2})?$/;

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const nameValidator = z
  .string()
  .trim()
  .min(1, "Enter your full name")
  .max(150, "Name must be 150 characters or fewer");

export const personalEmailValidator = z
  .string()
  .trim()
  .max(254, "Email must be 254 characters or fewer")
  .email("Enter a valid personal email");

export const indianPhoneValidator = z
  .string()
  .trim()
  .regex(phoneRegex, "Enter 10 digits starting with 6, 7, 8, or 9 (no +91 or spaces)");

export const dobValidator = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
  .refine((val) => {
    const [y, m, d] = val.split("-").map(Number);
    const parsed = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1));
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() !== (m ?? 1) - 1 ||
      parsed.getUTCDate() !== d
    ) {
      return false;
    }
    return val <= todayIsoDate();
  }, "Date of birth cannot be in the future");

export const genderValidator = z.enum(["Male", "Female", "Other"], {
  message: "Select your gender",
});

export const aadhaarValidator = z
  .string()
  .trim()
  .refine(
    (val) => !val || aadhaarRegex.test(val),
    "Aadhaar must be 12 digits starting with 2–9",
  );

export const panValidator = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => !val || panRegex.test(val),
    "PAN must follow AAAAA9999A format",
  );

export const yearValidator = z.coerce
  .number({ message: "Enter a valid year" })
  .int("Enter a whole year")
  .min(1900, "Year must be 1900 or later")
  .max(2100, "Year must be 2100 or earlier");

export const sgpaValidator = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (!twoDecimalRegex.test(val)) return false;
      const num = Number(val);
      return Number.isFinite(num) && num >= 0 && num <= 10;
    },
    "SGPA must be between 0.00 and 10.00 (max 2 decimals)",
  );

export const personalBiodataSchema = z.object({
  name: nameValidator.optional().or(z.literal("")),
  personalEmail: personalEmailValidator.optional().or(z.literal("")),
  phoneNo: indianPhoneValidator.optional().or(z.literal("")),
  whatsappNo: indianPhoneValidator.optional().or(z.literal("")),
  dateOfBirth: dobValidator.optional().or(z.literal("")),
  gender: genderValidator.optional().or(z.literal("")),
  aadhaarNo: aadhaarValidator.optional().or(z.literal("")),
  panNo: panValidator.optional().or(z.literal("")),
});

export const qualificationTypeSchema = z.enum([
  "CLASS_10",
  "CLASS_12",
  "DIPLOMA",
  "UG",
  "PG",
  "PHD",
  "OTHER",
]);

export const qualificationFormSchema = z
  .object({
    qualificationType: qualificationTypeSchema,
    qualificationTitle: z.string().trim().max(150).optional().or(z.literal("")),
    institutionName: z.string().trim().max(200).optional().or(z.literal("")),
    boardOrUniversity: z.string().trim().max(200).optional().or(z.literal("")),
    admissionYear: z.string().trim().optional().or(z.literal("")),
    passingYear: z.string().trim().optional().or(z.literal("")),
    percentage: z.string().trim().optional().or(z.literal("")),
    cgpa: z.string().trim().optional().or(z.literal("")),
    cgpaScale: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((val, ctx) => {
    const parseYearField = (raw: string | undefined, field: "admissionYear" | "passingYear") => {
      if (!raw) return null;
      const parsed = yearValidator.safeParse(raw);
      if (!parsed.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field],
          message: parsed.error.issues[0]?.message ?? "Invalid year",
        });
        return null;
      }
      return parsed.data;
    };

    const adm = parseYearField(val.admissionYear, "admissionYear");
    const pass = parseYearField(val.passingYear, "passingYear");
    if (adm !== null && pass !== null && pass < adm) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["passingYear"],
        message: "Passing year cannot be before admission year",
      });
    }

    if (val.percentage) {
      const pct = Number(val.percentage);
      if (!twoDecimalRegex.test(val.percentage) || !Number.isFinite(pct) || pct < 0 || pct > 100) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["percentage"],
          message: "Percentage must be between 0 and 100 (max 2 decimals)",
        });
      }
    }

    let cgpaNum: number | null = null;
    if (val.cgpa) {
      const parsed = Number(val.cgpa);
      if (!twoDecimalRegex.test(val.cgpa) || !Number.isFinite(parsed) || parsed < 0 || parsed > 999.99) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cgpa"],
          message: "CGPA must be between 0 and 999.99 (max 2 decimals)",
        });
      } else {
        cgpaNum = parsed;
      }
    }

    let scaleNum: number | null = null;
    if (val.cgpaScale) {
      const parsed = Number(val.cgpaScale);
      if (
        !twoDecimalRegex.test(val.cgpaScale) ||
        !Number.isFinite(parsed) ||
        parsed < 0.01 ||
        parsed > 999.99
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cgpaScale"],
          message: "CGPA scale must be between 0.01 and 999.99",
        });
      } else {
        scaleNum = parsed;
      }
    }

    if (cgpaNum !== null && scaleNum !== null && cgpaNum > scaleNum) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cgpa"],
        message: "CGPA must not exceed CGPA scale",
      });
    }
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
