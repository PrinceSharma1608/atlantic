import { DEMO_ACCOUNT } from "@/lib/config/constants";

export interface MockAccount {
  id: string;
  email: string;
  password: string;
  role: "student" | "tpo";
  full_name: string;
  must_change_password: boolean;
  onboarding_step: number;
  onboarding_complete: boolean;
}

export interface MockJob {
  id: number;
  company: { id: number; name: string; logo_url: string | null };
  title: string;
  job_type: "full_time" | "internship" | "internship_ppo";
  location: string;
  ctc_lpa: number | null;
  stipend_monthly: number | null;
  deadline: string;
  status: "open" | "closed" | "upcoming";
  eligibility: { eligible: boolean; reasons: string[] };
  applied: boolean;
  description: string;
  rounds: Array<{ name: string; description?: string; scheduled_at: string | null }>;
  eligibility_rules: {
    min_cgpa: number | null;
    max_backlogs: number | null;
    branches: string[];
    batches: number[];
    min_10th: number | null;
    min_12th: number | null;
  };
  questions: Array<{
    id: number;
    label: string;
    type: "text" | "textarea" | "select" | "boolean";
    required: boolean;
    options?: string[];
  }>;
}

export interface MockApplication {
  id: number;
  job: { id: number; title: string; company: { id: number; name: string; logo_url: string | null } };
  status: "applied" | "shortlisted" | "in_process" | "selected" | "rejected" | "withdrawn";
  current_stage: string | null;
  stages: Array<{
    name: string;
    status: "pending" | "scheduled" | "passed" | "failed";
    scheduled_at: string | null;
  }>;
  applied_at: string;
}

export interface MockNotification {
  id: number;
  title: string;
  body: string;
  kind: "drive" | "application" | "offer" | "announcement" | "system";
  read: boolean;
  created_at: string;
  href: string;
}

export interface MockOffer {
  id: number;
  company: string;
  role: string;
  ctc_lpa: number;
  status: "pending" | "accepted" | "declined" | "expired";
  respond_by: string;
  terms_note: string;
}

export interface MockResume {
  id: number;
  name: string;
  created_at: string;
  is_primary: boolean;
  warnings: string[];
  size_bytes: number;
}

export interface MockAnnouncement {
  id: number;
  cycle_id: number;
  title: string;
  body_html_safe: string;
  posted_at: string;
  pinned: boolean;
  attachments: Array<{ name: string; url: string }>;
}

export interface MockCalendarEvent {
  id: number;
  type: "deadline" | "test" | "interview" | "event";
  title: string;
  starts_at: string;
  ends_at: string | null;
  job_id: number | null;
}

const COMPANIES = [
  "Acme Systems",
  "KiteLabs",
  "Northstar AI",
  "Vertex Cloud",
  "Aravalli FinTech",
  "Jaipur Silicon",
  "Nimbus Data",
  "Meridian Pay",
  "Pulse Robotics",
  "Beacon Security",
];

const ROLES = [
  "SDE Intern",
  "Software Engineer",
  "Backend Developer",
  "Frontend Engineer",
  "Data Analyst",
  "ML Engineer",
];

const LOCATIONS = ["Bengaluru", "Hyderabad", "Gurugram", "Pune", "Jaipur", "Remote"];

function buildSeedJobs(): MockJob[] {
  const baseDate = new Date("2026-12-12T18:00:00Z").getTime();
  return Array.from({ length: 30 }, (_, idx) => {
    const id = idx + 1;
    const companyName = COMPANIES[idx % COMPANIES.length]!;
    const title = ROLES[idx % ROLES.length]!;
    const status: MockJob["status"] =
      idx < 16 ? "open" : idx < 23 ? "upcoming" : "closed";
    const eligible = idx % 5 !== 4;
    const applied = id <= 6;
    const jobType: MockJob["job_type"] =
      idx % 3 === 0 ? "internship" : idx % 3 === 1 ? "internship_ppo" : "full_time";
    const deadline = new Date(
      baseDate + (status === "closed" ? -((idx - 20) * 86_400_000) : (idx + 2) * 86_400_000),
    ).toISOString();

    return {
      id,
      company: { id: (idx % COMPANIES.length) + 1, name: companyName, logo_url: null },
      title,
      job_type: jobType,
      location: LOCATIONS[idx % LOCATIONS.length]!,
      ctc_lpa: jobType === "internship" ? null : Number((10 + (idx % 9) * 1.5).toFixed(1)),
      stipend_monthly: jobType === "full_time" ? null : 35000 + (idx % 5) * 5000,
      deadline,
      status,
      eligibility: eligible
        ? { eligible: true, reasons: [] }
        : {
            eligible: false,
            reasons: ["Requires CGPA ≥ 9.00 (yours: 8.70)"],
          },
      applied,
      description: `Join ${companyName} as a ${title} working on distributed web platforms, automated testing, and scalable student-facing services.`,
      rounds: [
        { name: "Online Assessment", description: "90-minute coding & aptitude test", scheduled_at: deadline },
        { name: "Technical Interview", description: "DSA, systems, and projects", scheduled_at: null },
        { name: "HR Discussion", description: "Role alignment and offer review", scheduled_at: null },
      ],
      eligibility_rules: {
        min_cgpa: eligible ? 7.5 : 9.0,
        max_backlogs: 0,
        branches: ["CSE", "IT", "CCE"],
        batches: [2028],
        min_10th: 75,
        min_12th: 75,
      },
      questions: [
        {
          id: id * 10 + 1,
          label: "Preferred work location",
          type: "select",
          required: true,
          options: ["Bengaluru", "Hyderabad", "Remote"],
        },
        {
          id: id * 10 + 2,
          label: "Briefly describe a recent project",
          type: "textarea",
          required: false,
        },
      ],
    };
  });
}

export interface MockAdminStudent {
  reg_no: string;
  full_name: string;
  muj_email: string;
  degree: { code: string; name: string; level: string };
  specialization: string;
  mode: string;
  current_semester: number;
  admission_year: number;
  graduation_year: number;
  cgpa: number | null;
  active_backlogs: number;
  total_backlogs: number;
  lateral_entry: boolean;
  education_gap_years: number;
  profile_verified: boolean;
  verified_at: string | null;
  semesters: Array<{ semester: number; sgpa: number }>;
  qualifications: Array<{
    id: number;
    type: "10th" | "12th" | "diploma";
    institution: string;
    board: string;
    percentage: number | null;
    cgpa: number | null;
    scale: number | null;
    verified: boolean;
  }>;
  flag: { is_flagged: boolean; comment: string };
}

export interface MockImportHistory {
  id: number;
  file_name: string;
  uploaded_by: string;
  rows_total: number;
  rows_updated: number;
  errors_count: number;
  status: "completed" | "partial" | "failed";
  created_at: string;
}

const ADMIN_SEED_NAMES = [
  "Prince Sharma",
  "Aarav Mehta",
  "Ananya Verma",
  "Rohan Kapoor",
  "Diya Nair",
  "Kabir Malhotra",
  "Ishita Joshi",
  "Siddharth Rao",
  "Neha Agarwal",
  "Vikramaditya Singh",
  "Tanvi Kulkarni",
  "Arjun Saxena",
  "Priya Deshmukh",
  "Harshvardhan Gupta",
  "Meera Iyer",
  "Aditya Bansal",
  "Kavya Sharma",
  "Devansh Tiwari",
  "Sanya Arora",
  "Pranav Menon",
  "Riya Chawla",
  "Nikhil Choudhary",
  "Shreya Bhatia",
  "Kunal Mishra",
];

const ADMIN_SEED_BRANCHES = [
  { code: "BTECH", name: "Bachelor of Technology", level: "UG", spec: "CSE" },
  { code: "BTECH", name: "Bachelor of Technology", level: "UG", spec: "IT" },
  { code: "BTECH", name: "Bachelor of Technology", level: "UG", spec: "Data Science & Engineering" },
  { code: "BTECH", name: "Bachelor of Technology", level: "UG", spec: "ECE" },
  { code: "MCA", name: "Master of Computer Applications", level: "PG", spec: "Cloud Computing" },
];

function buildAdminStudents(): MockAdminStudent[] {
  return ADMIN_SEED_NAMES.map((name, idx) => {
    const regNo = `240000${String(idx + 1).padStart(4, "0")}`;
    const branch = ADMIN_SEED_BRANCHES[idx % ADMIN_SEED_BRANCHES.length]!;
    const activeBacklogs = idx % 7 === 0 && idx > 0 ? 1 : 0;
    const totalBacklogs = activeBacklogs > 0 ? 2 : idx % 5 === 0 && idx > 0 ? 1 : 0;
    const verified = idx % 4 !== 2;
    const flagged = idx === 3 || idx === 11;
    const baseSgpa = Number((8.9 - (idx % 6) * 0.25).toFixed(2));
    const slug = name.toLowerCase().split(" ")[0] ?? "student";

    return {
      reg_no: regNo,
      full_name: name,
      muj_email: idx === 0 ? DEMO_ACCOUNT.email : `${slug}.${regNo}@muj.manipal.edu`,
      degree: { code: branch.code, name: branch.name, level: branch.level },
      specialization: branch.spec,
      mode: "Regular",
      current_semester: branch.level === "PG" ? 2 : 4,
      admission_year: branch.level === "PG" ? 2025 : 2024,
      graduation_year: 2028,
      cgpa: idx === 0 ? 8.7 : baseSgpa,
      active_backlogs: activeBacklogs,
      total_backlogs: totalBacklogs,
      lateral_entry: idx % 10 === 9,
      education_gap_years: idx % 8 === 0 && idx > 0 ? 1 : 0,
      profile_verified: verified,
      verified_at: verified ? "2026-12-01T10:00:00Z" : null,
      semesters: [
        { semester: 1, sgpa: Number((baseSgpa + 0.15).toFixed(2)) },
        { semester: 2, sgpa: baseSgpa },
        { semester: 3, sgpa: Number((baseSgpa - 0.1).toFixed(2)) },
        { semester: 4, sgpa: idx === 0 ? 8.55 : Number((baseSgpa + 0.05).toFixed(2)) },
      ],
      qualifications: [
        {
          id: idx * 2 + 1,
          type: "10th",
          institution: "Delhi Public School Jaipur",
          board: "CBSE",
          percentage: Number((92.4 - (idx % 5) * 1.3).toFixed(1)),
          cgpa: null,
          scale: null,
          verified,
        },
        {
          id: idx * 2 + 2,
          type: "12th",
          institution: "Delhi Public School Jaipur",
          board: "CBSE",
          percentage: Number((88.2 - (idx % 6) * 1.4).toFixed(1)),
          cgpa: null,
          scale: null,
          verified,
        },
      ],
      flag: {
        is_flagged: flagged,
        comment: flagged ? "Pending marksheet verification from ERP." : "",
      },
    };
  });
}

function createInitialDb() {
  const jobs = buildSeedJobs();
  const adminStudents = buildAdminStudents();
  const importHistory: MockImportHistory[] = [
    {
      id: 103,
      file_name: "muj_sem4_batch2028_sync.xlsx",
      uploaded_by: "tpo@jaipur.manipal.edu",
      rows_total: 24,
      rows_updated: 24,
      errors_count: 0,
      status: "completed",
      created_at: "2026-12-01T10:05:00Z",
    },
    {
      id: 102,
      file_name: "qualifications_10th_12th_reverify.csv",
      uploaded_by: "tpo@jaipur.manipal.edu",
      rows_total: 18,
      rows_updated: 16,
      errors_count: 2,
      status: "partial",
      created_at: "2026-11-24T15:20:00Z",
    },
    {
      id: 101,
      file_name: "sem3_backlog_clearance.xlsx",
      uploaded_by: "tpo@jaipur.manipal.edu",
      rows_total: 12,
      rows_updated: 12,
      errors_count: 0,
      status: "completed",
      created_at: "2026-11-10T09:30:00Z",
    },
  ];
  const applications: MockApplication[] = [
    {
      id: 1,
      job: { id: jobs[0]!.id, title: jobs[0]!.title, company: jobs[0]!.company },
      status: "shortlisted",
      current_stage: "Technical Interview",
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-12-02T10:00:00Z" },
        { name: "Online Assessment", status: "passed", scheduled_at: "2026-12-06T14:00:00Z" },
        { name: "Technical Interview", status: "scheduled", scheduled_at: "2026-12-16T11:00:00Z" },
        { name: "HR Discussion", status: "pending", scheduled_at: null },
      ],
      applied_at: "2026-12-02T10:00:00Z",
    },
    {
      id: 2,
      job: { id: jobs[1]!.id, title: jobs[1]!.title, company: jobs[1]!.company },
      status: "in_process",
      current_stage: "Online Assessment",
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-12-04T09:30:00Z" },
        { name: "Online Assessment", status: "scheduled", scheduled_at: "2026-12-14T16:00:00Z" },
        { name: "Technical Interview", status: "pending", scheduled_at: null },
      ],
      applied_at: "2026-12-04T09:30:00Z",
    },
    {
      id: 3,
      job: { id: jobs[2]!.id, title: jobs[2]!.title, company: jobs[2]!.company },
      status: "applied",
      current_stage: "Resume Screening",
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-12-08T12:00:00Z" },
        { name: "Resume Screening", status: "pending", scheduled_at: null },
      ],
      applied_at: "2026-12-08T12:00:00Z",
    },
    {
      id: 4,
      job: { id: jobs[3]!.id, title: jobs[3]!.title, company: jobs[3]!.company },
      status: "selected",
      current_stage: "Offer Extended",
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-11-20T09:00:00Z" },
        { name: "Online Assessment", status: "passed", scheduled_at: "2026-11-23T14:00:00Z" },
        { name: "Technical Interview", status: "passed", scheduled_at: "2026-11-28T11:00:00Z" },
        { name: "Offer Extended", status: "passed", scheduled_at: "2026-12-05T15:00:00Z" },
      ],
      applied_at: "2026-11-20T09:00:00Z",
    },
    {
      id: 5,
      job: { id: jobs[4]!.id, title: jobs[4]!.title, company: jobs[4]!.company },
      status: "rejected",
      current_stage: "Online Assessment",
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-11-18T10:00:00Z" },
        { name: "Online Assessment", status: "failed", scheduled_at: "2026-11-22T10:00:00Z" },
      ],
      applied_at: "2026-11-18T10:00:00Z",
    },
    {
      id: 6,
      job: { id: jobs[5]!.id, title: jobs[5]!.title, company: jobs[5]!.company },
      status: "withdrawn",
      current_stage: null,
      stages: [
        { name: "Application Submitted", status: "passed", scheduled_at: "2026-12-01T10:00:00Z" },
      ],
      applied_at: "2026-12-01T10:00:00Z",
    },
  ];

  const notifications: MockNotification[] = Array.from({ length: 12 }, (_, idx) => ({
    id: idx + 1,
    title:
      idx < 4
        ? `New drive opened: ${jobs[idx]!.company.name}`
        : idx < 8
          ? `Shortlist update: ${jobs[idx % 4]!.company.name}`
          : "Placement cell reminder",
    body:
      idx < 4
        ? `${jobs[idx]!.title} applications close soon. Review eligibility and apply.`
        : "Check your schedule and confirm availability in the portal.",
    kind: idx < 4 ? "drive" : idx < 8 ? "application" : "announcement",
    read: idx >= 5,
    created_at: new Date(Date.now() - idx * 3_600_000 * 6).toISOString(),
    href: idx < 4 ? `/jobs/${jobs[idx]!.id}` : "/applications",
  }));

  const offers: MockOffer[] = [
    {
      id: 1,
      company: "Vertex Cloud",
      role: "Frontend Engineer",
      ctc_lpa: 14.5,
      status: "pending",
      respond_by: "2026-12-22T18:00:00Z",
      terms_note: "Full-time offer starting July 2027. Includes relocation assistance.",
    },
    {
      id: 2,
      company: "Jaipur Silicon",
      role: "Embedded Intern",
      ctc_lpa: 9.0,
      status: "declined",
      respond_by: "2026-11-30T18:00:00Z",
      terms_note: "6-month internship with PPO evaluation.",
    },
    {
      id: 3,
      company: "Beacon Security",
      role: "Security Analyst Intern",
      ctc_lpa: 11.0,
      status: "expired",
      respond_by: "2026-11-15T18:00:00Z",
      terms_note: "Response window closed on 15 Nov 2026.",
    },
  ];

  const resumes: MockResume[] = [
    {
      id: 1,
      name: "Resume_Prince_SDE.pdf",
      created_at: "2026-11-28T09:15:00Z",
      is_primary: true,
      warnings: ["Missing portfolio link"],
      size_bytes: 184_320,
    },
    {
      id: 2,
      name: "Prince_Sharma_ML.pdf",
      created_at: "2026-11-14T16:40:00Z",
      is_primary: false,
      warnings: [],
      size_bytes: 215_040,
    },
  ];

  const announcements: MockAnnouncement[] = [
    {
      id: 1,
      cycle_id: 1,
      title: "Semester 4 Academic Data Synced",
      body_html_safe:
        "<p>CGPA and backlog records up to <strong>Semester 4</strong> have been uploaded by the Placement Cell. Please review your profile and submit a correction request if you spot any discrepancy.</p>",
      posted_at: "2026-12-01T10:30:00Z",
      pinned: true,
      attachments: [
        { name: "Placement_Policy_2028.pdf", url: "https://example.invalid/policy-2028.pdf" },
      ],
    },
    {
      id: 2,
      cycle_id: 1,
      title: "Pre-Placement Talk Schedule — December Week 3",
      body_html_safe:
        "<p>Attendance is mandatory for shortlisted students. Carry your MUJ ID card and formal attire.</p><ul><li>Acme Systems: 15 Dec, 10:00 AM</li><li>KiteLabs: 17 Dec, 2:00 PM</li></ul>",
      posted_at: "2026-12-10T09:00:00Z",
      pinned: false,
      attachments: [],
    },
    {
      id: 3,
      cycle_id: 1,
      title: "Resume Verification & One-Offer Policy Reminder",
      body_html_safe:
        "<p>Ensure your primary PDF resume is up to date before applying. Review guidelines on the <a href=\"https://muj.manipal.edu\">MUJ Placement Portal</a>.</p>",
      posted_at: "2026-12-12T11:00:00Z",
      pinned: false,
      attachments: [],
    },
  ];

  const calendarEvents: MockCalendarEvent[] = [
    {
      id: 1,
      type: "test",
      title: "KiteLabs · Online Assessment",
      starts_at: "2026-12-14T10:30:00Z",
      ends_at: "2026-12-14T12:00:00Z",
      job_id: 2,
    },
    {
      id: 2,
      type: "interview",
      title: "Acme Systems · Technical Interview",
      starts_at: "2026-12-16T05:30:00Z",
      ends_at: "2026-12-16T06:30:00Z",
      job_id: 1,
    },
    {
      id: 3,
      type: "deadline",
      title: "Northstar AI · Application Deadline",
      starts_at: "2026-12-18T12:30:00Z",
      ends_at: null,
      job_id: 3,
    },
    {
      id: 4,
      type: "event",
      title: "Placement Cell Resume Clinic",
      starts_at: "2026-12-13T11:00:00Z",
      ends_at: "2026-12-13T12:30:00Z",
      job_id: null,
    },
  ];

  const accounts: MockAccount[] = [
    {
      id: "2400000001",
      email: DEMO_ACCOUNT.email,
      password: DEMO_ACCOUNT.password,
      role: "student",
      full_name: "Prince Sharma",
      must_change_password: false,
      onboarding_step: 3,
      onboarding_complete: true,
    },
    {
      id: "2400000002",
      email: "firstlogin.2400000002@muj.manipal.edu",
      password: "TempPass@1",
      role: "student",
      full_name: "",
      must_change_password: true,
      onboarding_step: 0,
      onboarding_complete: false,
    },
    {
      id: "2400000003",
      email: "onboarding.2400000003@muj.manipal.edu",
      password: "Pass@12345",
      role: "student",
      full_name: "",
      must_change_password: false,
      onboarding_step: 0,
      onboarding_complete: false,
    },
    {
      id: "TPO0000001",
      email: "tpo@jaipur.manipal.edu",
      password: "Admin@12345",
      role: "tpo",
      full_name: "Placement Cell TPO",
      must_change_password: false,
      onboarding_step: 3,
      onboarding_complete: true,
    },
  ];

  return {
    accounts,
    pendingOtps: new Map<string, { otp: string; expiresAt: number; attemptsLeft: number }>(),
    idempotencyCache: new Map<string, MockApplication>(),
    scopedStateByEmail: new Map<string, {
      profile: {
        reg_no: string;
        full_name: string;
        gender: string;
        date_of_birth: string;
        muj_email: string;
        phone: string;
        whatsapp_number: string;
        degree: { code: string; name: string; level: string };
        specialization: string;
        mode: string;
        current_semester: number;
        admission_year: number;
        graduation_year: number;
        lateral_entry: boolean;
        education_gap_years: number;
        profile_verified: boolean;
        verified_at: string | null;
        qualifications: Array<{
          id: number;
          type: "10th" | "12th" | "diploma";
          institution: string;
          board: string;
          percentage: number | null;
          cgpa: number | null;
          scale: number | null;
          verified: boolean;
        }>;
        personal_email: string;
        linkedin_url: string;
        github_url: string;
        portfolio_url: string;
        flag: { is_flagged: boolean; comment: string };
      };
      appliedJobIds: Set<number>;
      applications: MockApplication[];
      resumes: MockResume[];
      notifications: MockNotification[];
      offers: MockOffer[];
    }>(),
    profile: {
      reg_no: "2400000001",
      full_name: "Prince Sharma",
      gender: "male",
      date_of_birth: "2006-05-14",
      muj_email: DEMO_ACCOUNT.email,
      phone: "9876543210",
      whatsapp_number: "9876543210",
      degree: { code: "BTECH", name: "Bachelor of Technology", level: "UG" },
      specialization: "CSE",
      mode: "Regular",
      current_semester: 4,
      admission_year: 2024,
      graduation_year: 2028,
      lateral_entry: false,
      education_gap_years: 0,
      profile_verified: true,
      verified_at: "2026-12-01T10:00:00Z",
      qualifications: [
        {
          id: 1,
          type: "10th" as const,
          institution: "Delhi Public School Jaipur",
          board: "CBSE",
          percentage: 93.6,
          cgpa: null,
          scale: null,
          verified: true,
        },
        {
          id: 2,
          type: "12th" as const,
          institution: "Delhi Public School Jaipur",
          board: "CBSE",
          percentage: 86.4,
          cgpa: null,
          scale: null,
          verified: true,
        },
      ],
      personal_email: "prince.sharma@gmail.com",
      linkedin_url: "https://linkedin.com/in/prince-sharma-muj",
      github_url: "https://github.com/prince-muj",
      portfolio_url: "",
      flag: { is_flagged: false, comment: "" },
    },
    academics: {
      cgpa: 8.7,
      active_backlogs: 0,
      total_backlogs: 0,
      lateral_entry: false,
      education_gap_years: 0,
      admission_year: 2024,
      graduation_year: 2028,
      profile_verified: true,
      verified_at: "2026-12-01T10:00:00Z",
      updated_for_semester: 4,
      updated_at: "2026-12-01T10:00:00Z",
      semesters: [
        { semester: 1, sgpa: 9.12 },
        { semester: 2, sgpa: 8.65 },
        { semester: 3, sgpa: 8.48 },
        { semester: 4, sgpa: 8.55 },
        { semester: 5, sgpa: 0 },
        { semester: 6, sgpa: 0 },
        { semester: 7, sgpa: 0 },
        { semester: 8, sgpa: 0 },
      ],
    },
    cycles: [
      {
        id: 1,
        name: "Placement Cycle 2028",
        start_date: "2026-08-25",
        end_date: "2027-05-30",
        enrolled: true,
        is_active: true,
      },
    ],
    jobs,
    applications,
    notifications,
    offers,
    resumes,
    announcements,
    calendarEvents,
    adminStudents,
    importHistory,
    supportRequests: [] as Array<{
      id: number;
      category: string;
      subject: string;
      message: string;
      created_at: string;
    }>,
  };
}

export type MockDb = ReturnType<typeof createInitialDb>;

let dbInstance: MockDb = createInitialDb();

export function getMockDb(): MockDb {
  return dbInstance;
}

export function resetMockDb(): void {
  dbInstance = createInitialDb();
}
