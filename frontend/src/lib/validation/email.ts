import { z } from "zod";

/** Isolated MUJ student signup email domain and batch regex so batch prefixes can change in one place. */
export const MUJ_EMAIL_DOMAIN = "muj.manipal.edu";
export const STUDENT_EMAIL_REGEX = /^[A-Za-z]+\.24\d{8}@muj\.manipal\.edu$/i;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(STUDENT_EMAIL_REGEX, "Use your MUJ email, e.g. name.2412345678@muj.manipal.edu");

/** Login accepts both @muj.manipal.edu (students) and @jaipur.manipal.edu (TPO/staff). */
export const loginEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address");

export const STAFF_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@jaipur\.manipal\.edu$/i;
export const MULTI_BATCH_STUDENT_REGEX = /^[A-Za-z]+\.2[3-9]\d{8}@muj\.manipal\.edu$/i;

/** Combined signup validator: students (batches >= 2023) and staff (@jaipur.manipal.edu). */
export const signupEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(
    (val) => MULTI_BATCH_STUDENT_REGEX.test(val) || STAFF_EMAIL_REGEX.test(val),
    "Use your MUJ student email (name.24XXXXXXXX@muj.manipal.edu) or staff email (@jaipur.manipal.edu)",
  );
