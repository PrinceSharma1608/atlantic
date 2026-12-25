import { toFiniteNumber } from "@/lib/utils/format";
import { isFieldPopulated } from "@/lib/utils/null-only";
import type {
  AcademicDetails,
  BiodataQualification,
  CompletenessItem,
  PersonalDetails,
  ProfileCompleteness,
  ResumeFile,
} from "@/types/domain";

export interface CompletenessInput {
  personal?: PersonalDetails | null;
  academic?: AcademicDetails | null;
  qualifications?: BiodataQualification[];
  resumes?: ResumeFile[];
  fileManagerReady: boolean;
  completedKeys?: string[];
}

/**
 * Compute student profile completeness purely from Sprint 02 GET responses.
 * Excluded (optional): `whatsappNo`, `aadhaarNo`, `panNo`.
 */
export function computeProfileCompleteness({
  completedKeys,
  personal,
  academic,
  qualifications = [],
  resumes = [],
  fileManagerReady,
}: CompletenessInput): ProfileCompleteness {
  const hasSgpa = Boolean(
    academic?.semesterResults.some((item) => toFiniteNumber(item.sgpa) !== null),
  );

  const items: CompletenessItem[] = [
    {
      key: "name",
      label: "Full name",
      done: Boolean(personal?.name && personal.name.trim().length > 0),
      href: "/profile#personal",
    },
    {
      key: "personal_email",
      label: "Personal email",
      done: isFieldPopulated(personal?.personalEmail) && personal?.personalEmail !== "",
      href: "/profile#personal",
    },
    {
      key: "phone_no",
      label: "Mobile number",
      done: isFieldPopulated(personal?.phoneNo) && personal?.phoneNo !== "",
      href: "/profile#personal",
    },
    {
      key: "date_of_birth",
      label: "Date of birth",
      done: isFieldPopulated(personal?.dateOfBirth) && personal?.dateOfBirth !== "",
      href: "/profile#personal",
    },
    {
      key: "gender",
      label: "Gender",
      done: isFieldPopulated(personal?.gender) && personal?.gender !== "",
      href: "/profile#personal",
    },
    {
      key: "program_id",
      label: "Degree & program",
      done: isFieldPopulated(academic?.programId),
      href: "/profile#academics",
    },
    {
      key: "admission_year",
      label: "Admission year",
      done: isFieldPopulated(academic?.admissionYear),
      href: "/profile#academics",
    },
    {
      key: "graduation_year",
      label: "Graduation year",
      done: isFieldPopulated(academic?.graduationYear),
      href: "/profile#academics",
    },
    {
      key: "sgpa",
      label: "At least one semester SGPA",
      done: hasSgpa,
      href: "/profile#semesters",
    },
  ];

  if (fileManagerReady) {
    const hasClass10WithDoc = qualifications.some(
      (q) => q.qualificationType === "CLASS_10" && q.documents.length > 0,
    );
    const hasClass12WithDoc = qualifications.some(
      (q) => q.qualificationType === "CLASS_12" && q.documents.length > 0,
    );
    items.push(
      {
        key: "class_10",
        label: "Class 10 qualification + document",
        done: hasClass10WithDoc,
        href: "/profile#qualifications",
      },
      {
        key: "class_12",
        label: "Class 12 qualification + document",
        done: hasClass12WithDoc,
        href: "/profile#qualifications",
      },
      {
        key: "resume",
        label: "At least one resume",
        done: resumes.length > 0,
        href: "/profile#resumes",
      },
    );
  }

  if (completedKeys) {
    for (const item of items) item.done = completedKeys.includes(item.key);
  }
  const totalCount = items.length;
  const completedCount = items.filter((item) => item.done).length;
  const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  return {
    percent,
    completedCount,
    totalCount,
    items,
  };
}

/**
 * Derive the exact onboarding step (`0 | 1 | 2`) or `"complete"` directly from biodata records.
 */
export function deriveOnboardingStep(input: CompletenessInput): 0 | 1 | 2 | "complete" {
  const { personal, academic, qualifications = [], resumes = [], fileManagerReady } = input;

  const personalReady = Boolean(
    personal?.name?.trim() &&
    personal.personalEmail?.trim() &&
    personal.phoneNo?.trim() &&
    personal.dateOfBirth?.trim() &&
    personal.gender?.trim(),
  );
  if (!personalReady) return 0;

  const hasSgpa = Boolean(
    academic?.semesterResults.some((item) => toFiniteNumber(item.sgpa) !== null),
  );
  const academicReady = Boolean(
    academic &&
    isFieldPopulated(academic.programId) &&
    isFieldPopulated(academic.admissionYear) &&
    isFieldPopulated(academic.graduationYear) &&
    hasSgpa,
  );
  if (!academicReady) return 1;

  if (fileManagerReady) {
    const hasClass10WithDoc = qualifications.some(
      (q) => q.qualificationType === "CLASS_10" && q.documents.length > 0,
    );
    const hasClass12WithDoc = qualifications.some(
      (q) => q.qualificationType === "CLASS_12" && q.documents.length > 0,
    );
    if (!hasClass10WithDoc || !hasClass12WithDoc || resumes.length === 0) {
      return 2;
    }
  }

  return "complete";
}
