from decimal import Decimal
from unittest.mock import Mock

from django.test import skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from database.models import (
    Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
    SemesterSetting, StudentPersonal, StudentQualifications, Tpo, Notifications,
    JobPostings, JobApplications, StudentPlacements,
)
from database.test_support import UnmanagedTestCase
from utils.notifications import send_notification


class StudentServicesTests(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
              SemesterSetting, StudentPersonal, StudentQualifications, Tpo, Notifications,
              JobPostings, JobApplications, StudentPlacements)
    academic_url = "/api/biodata/academic/"
    settings_url = "/api/tpo/semesters/"

    def client_for(self, role, user_id):
        client = APIClient()
        client.force_authenticate(user=Mock(is_authenticated=True),
                                  token={"role": role, "user_id": user_id})
        return client

    def setUp(self):
        degree = Degrees.objects.create(degree_name="Test", degree_code="BT", level="UG")
        for pk in (1, 2):
            Programs.objects.create(program_id=pk, degree=degree, course_name=f"Course {pk}",
                                    mode="REGULAR", is_active=True)
        staff = Tpo.objects.create(name="Test", email="staff@jaipur.manipal.edu", role="TPO")
        self.staff = self.client_for("tpo", staff.pk)
        self.reg = "2412345678"
        Students.objects.create(reg_no=self.reg, email="a.2412345678@muj.manipal.edu",
                                is_active=True, created_at=timezone.now())
        self.student = self.client_for("student", self.reg)
        self.academic = StudentAcademics.objects.create(
            reg_no_id=self.reg, admission_year=2024, program_id=1, active_backlogs=0,
            total_backlogs=0, lateral_entry=False, education_gap_years=0, profile_verified=0,
        )

    def configure(self, semester, **fields):
        data = {"batch_year": 2024, "program_id": 1, "semester": semester, **fields}
        return self.staff.post(self.settings_url, data, format="json")

    def submit(self, *results):
        rows = [{"semester": sem, "sgpa": grade} for sem, grade in results]
        return self.student.post(self.academic_url, {"semester_results": rows}, format="json")

    def test_only_enabled_semesters_for_matching_cohort(self):
        self.assertEqual(self.student.post(self.settings_url, {}).status_code, 403)
        self.assertEqual(self.configure(6, credits=0).status_code, 400)
        self.assertEqual(self.configure(6, credits=10, program_id=2).status_code, 200)
        self.assertEqual(self.configure(6, credits=10, batch_year=2023).status_code, 200)
        self.assertEqual(self.submit((6, 8)).status_code, 400)
        self.assertEqual(self.configure(6, credits=12).status_code, 200)
        self.assertEqual(self.submit((6, 8), (8, 9)).status_code, 400)
        self.assertFalse(StudentSemesterResults.objects.exists())
        self.assertEqual(self.student.get(self.academic_url).data["available_semesters"],
                         [{"semester": 6, "credits": Decimal("12")}])
        self.assertEqual(self.configure(6, enabled=False).status_code, 200)
        self.assertEqual(self.submit((6, 8)).status_code, 400)

    def test_closed_grades_still_count_and_reweight_resets_verification(self):
        self.configure(6, credits=10)
        self.configure(7, credits=20)
        self.assertEqual(self.submit((6, 8)).status_code, 200)
        self.configure(6, enabled=False)
        self.assertEqual(self.submit((7, 9)).status_code, 200)
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.cgpa, Decimal("8.67"))
        StudentAcademics.objects.update(profile_verified=1, verified_at=timezone.now())
        self.assertEqual(self.configure(7, credits=10).data["academics_updated"], 1)
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.cgpa, Decimal("8.50"))
        self.assertEqual(self.academic.profile_verified, 0)
        self.assertIsNone(self.academic.verified_at)
        self.assertEqual(self.configure(8, credits=5.5).status_code, 200)
        self.assertEqual(self.submit((8, 10)).status_code, 200)
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.cgpa, Decimal("8.82"))

    @skipUnlessDBFeature("supports_json_field_contains")
    def test_notifications_are_private(self):
        for title, audience in [("public", {"all": True}), ("mine", {"reg_nos": [self.reg]}),
                                ("other", {"reg_nos": ["2499999999"]}), ("unknown", {"batch": 2024})]:
            send_notification(title=title, message="Test", recipients=audience)
        url = "/api/notifications/"
        self.assertEqual(self.staff.get(url).status_code, 403)
        self.assertEqual(APIClient().get(url).status_code, 401)
        rows = self.student.get(url).data["notifications"]
        self.assertEqual([row["title"] for row in rows], ["mine", "public"])
        self.assertNotIn("recipients", rows[0])
        self.assertTrue(self.student.get(url, {"limit": 1}).data["has_more"])

    def test_identity_masking_and_legacy_values(self):
        url = "/api/biodata/personal/"
        data = {"aadhaar_no": "234567890123", "pan_no": "ABCDE1234F"}
        self.assertEqual(self.student.post(url, data, format="json").status_code, 200)
        self.assertNotEqual(StudentPersonal.objects.get().pan_no, data["pan_no"])
        masked = self.student.get(url).data
        self.assertEqual(masked["aadhaar_no"], "********0123")
        self.assertEqual(masked["pan_no"], "******234F")
        StudentPersonal.objects.update(pan_no="broken")
        self.assertEqual(self.student.get(url).data["pan_no"], "****")

    def test_job_queries_without_edit_opens_at(self):
        for path in ("placement/jobs", "placement/applications", "placement/my-placements", "dash/student"):
            with self.subTest(path=path):
                self.assertEqual(self.student.get(f"/api/{path}/").status_code, 200)
