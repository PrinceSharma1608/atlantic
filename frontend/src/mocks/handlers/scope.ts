import type { MockAccount, MockDb } from "@/mocks/data/seed";

export function getScopedStudentState(db: MockDb, account: MockAccount) {
  let scoped = db.scopedStateByEmail.get(account.email);
  if (!scoped) {
    const isDemo = account.email === "demo.2400000001@muj.manipal.edu";
    const emailRegMatch = account.email.match(/\.(\d{10})@/);
    const derivedRegNo = /^\d{10}$/.test(account.id)
      ? account.id
      : (emailRegMatch?.[1] ?? account.id);
    scoped = {
      personal: isDemo
        ? structuredClone(db.demoBiodata.personal)
        : {
            reg_no: derivedRegNo,
            name: account.full_name ? account.full_name : null,
            email: account.email,
            personal_email: null,
            phone_no: null,
            whatsapp_no: null,
            date_of_birth: null,
            gender: null,
            aadhaar_no: null,
            pan_no: null,
          },
      academic: isDemo
        ? structuredClone(db.demoBiodata.academic)
        : {
            reg_no: derivedRegNo,
            program_id: null,
            degree_id: null,
            degree_code: null,
            degree_name: null,
            specialization: null,
            mode: null,
            admission_year: null,
            graduation_year: null,
            cgpa: null,
            active_backlogs: 0,
            total_backlogs: 0,
            lateral_entry: false,
            education_gap_years: 0,
            profile_verified: 0,
            verified_at: null,
            semester_results: [],
          },
      qualifications: isDemo ? structuredClone(db.demoBiodata.qualifications) : [],
      files: isDemo ? structuredClone(db.demoBiodata.files) : [],
      resumes: isDemo ? structuredClone(db.demoBiodata.resumes) : [],
      flag: { is_flagged: false, comment: "" },
      appliedJobIds: new Set(db.jobs.filter((j) => j.applied).map((j) => j.id)),
      applications: structuredClone(db.applications),
      notifications: structuredClone(db.notifications),
      offers: structuredClone(db.offers),
    };
    db.scopedStateByEmail.set(account.email, scoped);
  }
  return scoped;
}
