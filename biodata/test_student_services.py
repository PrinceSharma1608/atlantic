from decimal import Decimal
from unittest.mock import Mock

from django.test import skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from database.models import (
    Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
    Files, QualificationDocuments, StudentResumes,
    SemesterSetting, StudentPersonal, StudentQualifications, Tpo, Notifications,
    JobPostings, JobApplications, StudentPlacements, ProfileCorrectionRequests,
)
from database.test_support import UnmanagedTestCase
from utils.notifications import send_notification


class StudentServicesTests(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
              SemesterSetting, StudentPersonal, StudentQualifications, Tpo, Notifications,
              JobPostings, JobApplications, StudentPlacements, ProfileCorrectionRequests,
              Files, QualificationDocuments, StudentResumes)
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

    def test_flat_correction_proposal_and_tpo_backlog_update(self):
        url = f"/api/tpo/students/{self.reg}/profile/"
        proposed = {"active_backlogs": 1, "total_backlogs": 3, "name": "Riya"}
        response = self.student.post("/api/biodata/correction-requests/", {
            "reason": "Correct my details", "changes": proposed,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        record = ProfileCorrectionRequests.objects.get()
        self.assertEqual(record.requested_changes, {
            "personal": {"name": "Riya"}, "academic": {"active_backlogs": 1, "total_backlogs": 3},
        })
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.total_backlogs, 0)
        self.assertEqual(self.student.patch(url, {"changes": proposed}, format="json").status_code, 403)
        response = self.staff.patch(url, {
            "changes": {"active_backlogs": 1, "total_backlogs": 3},
            "cgpa_verified": False, "request_id": record.pk, "status": "RESOLVED",
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.academic.refresh_from_db()
        self.assertEqual((self.academic.active_backlogs, self.academic.total_backlogs), (1, 3))
        record.refresh_from_db()
        self.assertEqual(record.status, "RESOLVED")

    def test_correction_requires_changes_but_resolution_can_be_empty(self):
        url = "/api/biodata/correction-requests/"
        for body in ({}, {"changes":{}}, {"changes":{"academic":{}, "semester_results":[]}}):
            response = self.student.post(url, {"reason":"Check my grade", **body}, format="json")
            self.assertEqual(response.status_code, 400)
        self.assertFalse(ProfileCorrectionRequests.objects.exists())
        response = self.student.post(url, {"reason":"Check name","changes":{"name":"Sample"}}, format="json")
        self.assertEqual(response.status_code, 201)
        decision = self.staff.patch(f"/api/tpo/students/{self.reg}/profile/", {
            "request_id":response.data["request_id"], "status":"RESOLVED"
        }, format="json")
        self.assertEqual(decision.status_code, 200)
        self.assertIsNone(decision.data["profile"]["personal"]["name"])

    def test_backlog_aliases_keep_existing_validation(self):
        url = f"/api/tpo/students/{self.reg}/profile/"
        for changes in ({"active_backlogs": 2, "total_backlogs": 1},
                        {"active_backlogs": -1}, {"total_backlogs": False},
                        {"active_backlogs": 1, "academic": {"active_backlogs": 0}},
                        {"total_backlogs": 1, "academic": None}, {"unknown": 2}):
            with self.subTest(changes=changes):
                response = self.staff.patch(url, {"changes": changes}, format="json")
                self.assertEqual(response.status_code, 400, response.data)
        self.academic.refresh_from_db()
        self.assertEqual((self.academic.active_backlogs, self.academic.total_backlogs), (0, 0))
        response = self.staff.patch(url, {"changes": {
            "active_backlogs": 0, "academic": {"total_backlogs": 2},
        }}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["profile"]["academic"]["total_backlogs"], 2)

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
                                ("other", {"reg_nos": ["2499999999"]}), ("unknown", {"batch": 2023})]:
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

    def test_student_answers_lateral_entry_once(self):
        def missing():
            return self.student.get("/api/dash/student/").data["academic_performance"]["missing_fields"]

        for choice in (True, False):
            StudentAcademics.objects.update(lateral_entry=None)
            self.assertIsNone(self.student.get(self.academic_url).data["lateral_entry"])
            self.assertIn("lateral_entry", missing())
            for invalid in ("false", 0):
                response = self.student.post(self.academic_url, {"lateral_entry": invalid}, format="json")
                self.assertEqual(response.status_code, 400)
            response = self.student.post(self.academic_url, {"lateral_entry": choice}, format="json")
            self.assertEqual(response.data["updated_fields"], ["lateral_entry"])
            self.assertNotIn("lateral_entry", missing())
            retry = self.student.post(self.academic_url, {"lateral_entry": not choice}, format="json")
            self.assertEqual(retry.data["updated_fields"], [])
            self.assertIs(self.student.get(self.academic_url).data["lateral_entry"], choice)

    def test_first_backlog_and_gap_answers_are_locked(self):
        StudentAcademics.objects.update(active_backlogs=None, total_backlogs=None, education_gap_years=None)
        def save(**values):
            return self.student.post(self.academic_url, values, format="json")
        for bad in ({"active_backlogs": 3, "total_backlogs": 2},
                    {"education_gap_years": -1}, {"total_backlogs": 1.5}, {"active_backlogs": False}):
            self.assertEqual(save(**bad).status_code, 400)
        self.assertEqual(save(active_backlogs=1).status_code, 200)
        self.assertEqual(save(total_backlogs=0, education_gap_years=2).status_code, 400)
        self.assertIsNone(self.student.get(self.academic_url).data["education_gap_years"])
        self.assertEqual(save(total_backlogs=3, education_gap_years=0).status_code, 200)
        locked = save(active_backlogs=0, total_backlogs=5, education_gap_years=1)
        self.assertEqual(locked.data["updated_fields"], [])
        self.academic.refresh_from_db()
        self.assertEqual((self.academic.active_backlogs, self.academic.total_backlogs,
                          self.academic.education_gap_years), (1, 3, 0))

    def test_contact_updates_keep_identity_locked(self):
        url = "/api/biodata/personal/"
        old = {"name":"Student", "date_of_birth":"2003-01-01", "phone_no":"9123456789",
               "whatsapp_no":"9123456789", "personal_email":"a@example.com"}
        self.assertEqual(self.student.post(url, old, format="json").status_code, 200)
        contacts = {"phone_no":"8123456789", "whatsapp_no":"7123456789", "personal_email":"b@example.com"}
        changed = self.student.post(url, {**contacts, "name":"Changed", "date_of_birth":"2004-01-01"},
                                    format="json")
        self.assertCountEqual(changed.data["updated_fields"], contacts)
        self.assertEqual(self.student.post(url, {"phone_no":"bad"}, format="json").status_code, 400)
        saved = self.student.get(url).json()
        for key, value in {**old, **contacts}.items():
            self.assertEqual(saved[key], value)

    def test_program_limit_and_duplicate_semesters(self):
        self.assertEqual(self.configure(99, credits=10).status_code, 400)
        self.assertEqual(self.configure(9, credits=10).status_code, 400)
        self.assertEqual(self.staff.patch(self.settings_url, {
            "program_id": 1, "max_semesters": 10
        }, format="json").status_code, 200)
        self.assertEqual(self.configure(9, credits=10).status_code, 200)
        self.assertEqual(self.submit((9, 8), ("9", 9)).status_code, 400)
        self.assertFalse(StudentSemesterResults.objects.exists())
        self.assertEqual(self.submit((9, 8)).status_code, 200)
        self.assertEqual(self.staff.patch(self.settings_url, {
            "program_id": 1, "max_semesters": 8
        }, format="json").status_code, 400)

    def test_preserve_official_cgpa_on_reweight(self):
        self.configure(6, credits=10)
        self.submit((6, 8))
        url = f"/api/tpo/students/{self.reg}/profile/"
        def official(cgpa, verified):
            return self.staff.patch(url, {"changes": {"academic": {"cgpa": cgpa}},
                                          "cgpa_verified": verified}, format="json")
        self.assertEqual(official(9.2, True).status_code, 200)
        self.configure(6, credits=15)
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.official_cgpa, Decimal("9.20"))
        self.assertEqual(self.academic.cgpa, Decimal("9.20"))
        self.assertEqual(self.academic.calculated_cgpa, 8)
        self.assertEqual(self.academic.profile_verified, 1)
        self.configure(7, credits=15)
        self.submit((7, 9))
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.cgpa, Decimal("9.20"))
        self.assertEqual(self.academic.calculated_cgpa, Decimal("8.50"))
        self.assertEqual(official(None, False).status_code, 200)
        self.academic.refresh_from_db()
        self.assertEqual(self.academic.cgpa, Decimal("8.50"))

    @skipUnlessDBFeature("supports_json_field_contains")
    def test_announcements_by_batch_and_branch(self):
        def send(target):
            return self.staff.post("/api/tpo/announcements/", {
                "title": "Test", "message": "Sample", "recipients": target
            }, format="json")
        for target in [{"batch": 2024}, {"batch": 2023}, {"program_id": 1},
                       {"program_id": 2}, {"degree_id": self.academic.program.degree_id}]:
            self.assertEqual(send(target).status_code, 201)
        self.assertEqual(send({"unknown": 1}).status_code, 400)
        self.assertEqual(send({"all": True, "batch": 2024}).status_code, 400)
        self.assertEqual(len(self.student.get("/api/notifications/").data["notifications"]), 3)
