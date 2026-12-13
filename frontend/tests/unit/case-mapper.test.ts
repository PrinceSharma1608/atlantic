import { describe, expect, it } from "vitest";
import { toCamelCase, toSnakeCase } from "@/lib/api/case-mapper";

describe("case-mapper", () => {
  it("recursively converts snake_case objects and arrays to camelCase", () => {
    const input = {
      full_name: "Prince Sharma",
      must_change_password: false,
      results: [
        { job_type: "full_time", ctc_lpa: 12.5, company: { logo_url: null } },
      ],
    };

    expect(toCamelCase(input)).toEqual({
      fullName: "Prince Sharma",
      mustChangePassword: false,
      results: [
        { jobType: "full_time", ctcLpa: 12.5, company: { logoUrl: null } },
      ],
    });
  });

  it("recursively converts camelCase payloads to snake_case", () => {
    const payload = {
      resumeId: 4,
      personalEmail: "a@b.com",
      answers: [{ questionId: 10, value: "Bengaluru" }],
    };

    expect(toSnakeCase(payload)).toEqual({
      resume_id: 4,
      personal_email: "a@b.com",
      answers: [{ question_id: 10, value: "Bengaluru" }],
    });
  });
});
