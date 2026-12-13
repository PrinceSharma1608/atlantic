import type { MockAccount, MockDb } from "@/mocks/data/seed";

export function getScopedStudentState(db: MockDb, account: MockAccount) {
  let scoped = db.scopedStateByEmail.get(account.email);
  if (!scoped) {
    scoped = {
      profile: {
        ...db.profile,
        id: account.id,
        full_name: account.full_name,
        muj_email: account.email,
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
