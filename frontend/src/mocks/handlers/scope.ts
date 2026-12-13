import type { MockAccount, MockDb } from "@/mocks/data/seed";

export function getScopedStudentState(db: MockDb, account: MockAccount) {
  let scoped = db.scopedStateByEmail.get(account.email);
  if (!scoped) {
    const isFreshStudent = account.email !== "demo.2400000001@muj.manipal.edu" && !account.onboarding_complete;
    scoped = {
      profile: {
        ...structuredClone(db.profile),
        reg_no: account.id,
        full_name: account.full_name,
        muj_email: account.email,
        phone: isFreshStudent ? "" : db.profile.phone,
        whatsapp_number: isFreshStudent ? "" : db.profile.whatsapp_number,
        date_of_birth: isFreshStudent ? "" : db.profile.date_of_birth,
        personal_email: isFreshStudent ? "" : db.profile.personal_email,
        linkedin_url: isFreshStudent ? "" : db.profile.linkedin_url,
        github_url: isFreshStudent ? "" : db.profile.github_url,
        portfolio_url: isFreshStudent ? "" : db.profile.portfolio_url,
      },
      appliedJobIds: new Set(db.jobs.filter((j) => j.applied).map((j) => j.id)),
      applications: structuredClone(db.applications),
      resumes: structuredClone(db.resumes),
      notifications: structuredClone(db.notifications),
      offers: structuredClone(db.offers),
    };
    db.scopedStateByEmail.set(account.email, scoped);
  }
  return scoped;
}
