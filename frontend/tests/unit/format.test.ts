import { describe, expect, it } from "vitest";
import { formatCgpa, formatCtcLpa, formatFileSize, formatStipend } from "@/lib/utils/format";
import { formatCountdown, formatDate } from "@/lib/utils/date";
import { sanitizeHtml } from "@/lib/utils/sanitize";

describe("formatters & sanitizer", () => {
  it("formats CTC, stipend, CGPA, and file sizes", () => {
    expect(formatCtcLpa(12.5)).toBe("₹12.5 LPA");
    expect(formatCtcLpa(null)).toBe("Not disclosed");
    expect(formatStipend(40000)).toBe("₹40,000 / month");
    expect(formatCgpa(8.7)).toBe("8.70");
    expect(formatFileSize(182000)).toBe("178 KB");
  });

  it("formats countdowns and dates", () => {
    expect(formatCountdown(300)).toBe("05:00");
    expect(formatCountdown(5)).toBe("00:05");
    expect(formatDate("2026-12-20T18:00:00Z")).toContain("Dec");
  });

  it("strips dangerous script tags and javascript URLs from HTML", () => {
    const dirty =
      '<p>Hello</p><script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">bad</a><a href="https://muj.manipal.edu">ok</a>';
    const clean = sanitizeHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('rel="noopener noreferrer"');
    expect(clean).toContain("https://muj.manipal.edu");
  });
});
