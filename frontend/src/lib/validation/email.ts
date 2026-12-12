import { z } from "zod";

/** Isolated MUJ email domain and batch regex so batch prefixes can change in one place. */
export const MUJ_EMAIL_DOMAIN = "muj.manipal.edu";
export const STUDENT_EMAIL_REGEX = /^[A-Za-z]+\.24\d{8}@muj\.manipal\.edu$/i;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(STUDENT_EMAIL_REGEX, "Use your MUJ email, e.g. name.2412345678@muj.manipal.edu");

/** Login allows any non-empty MUJ email (including admins) while still rejecting obvious typos. */
export const loginEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid email address");
