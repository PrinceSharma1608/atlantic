from datetime import timedelta

from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.Auth import generate_token
from database.models import (
    Degrees, Programs, Students, StudentAcademics, Tpo, JobPostings,
    JobApplications, StudentPlacements, ProfileCorrectionRequests,
)
from database.test_support import UnmanagedTestCase
from .models import Feedback


class AdminTests(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, Tpo, JobPostings,
              JobApplications, StudentPlacements, ProfileCorrectionRequests, Feedback)
    inbox = "/api/admin/feedback/"
    dashboard = "/api/admin/dashboard/"
    body = {"type": "ISSUE", "title": "Upload", "message": "Cannot save", "page": "/resume"}

    def setUp(self):
        self.client = APIClient()
        with connection.cursor() as cursor:
            cursor.execute("CREATE TEMP TABLE revoked_access_tokens (jti varchar(128) PRIMARY KEY)")
        self.admin = self.staff("Admin")

    def staff(self, role):
        return Tpo.objects.create(name="Test", email=f"{role}@jaipur.manipal.edu",
                                  role=role, password="test")

    def student(self, reg="2412345678", active=True):
        return Students.objects.create(reg_no=reg, email=f"{reg}@muj.manipal.edu",
                                       password="test", is_active=active, last_login=timezone.now(),
                                       created_at=timezone.now())

    def sign_in(self, user):
        token = generate_token(user.pk, "student" if isinstance(user, Students) else "tpo", user)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_auth_required(self):
        for path in (self.inbox, self.dashboard):
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.post(self.inbox, self.body).status_code, 401)

    def test_permissions_and_identity(self):
        for user, role in [(self.student(), "student"), (self.staff("TPO"), "TPO"),
                           (self.staff("HoD"), "HOD"), (self.admin, "Admin")]:
            self.sign_in(user)
            result = self.client.post(self.inbox, self.body, format="json")
            self.assertEqual(result.status_code, 201, result.data)
            row = Feedback.objects.get(pk=result.data["feedback_id"])
            self.assertEqual((row.reporter_role, row.reporter_id), (role, str(user.pk)))
            for path in (self.inbox, self.dashboard):
                self.assertEqual(self.client.get(path).status_code, 200 if role == "Admin" else 403)

    def test_role_change_on_existing_session(self):
        self.sign_in(self.admin)
        Tpo.objects.filter(pk=self.admin.pk).update(role="TPO")
        for path in (self.inbox, self.dashboard):
            self.assertEqual(self.client.get(path).status_code, 403)

    def test_validation(self):
        self.sign_in(self.admin)
        for extra in [{"type": "other"}, {"title": " "}, {"title": 1}, {"message": "x"*5001},
                      {"page": "x"*201}, {"reporter_id": "123"}, {"reporter_role": "Admin"}]:
            self.assertEqual(self.client.post(self.inbox, self.body | extra, format="json").status_code, 400)
        self.assertFalse(Feedback.objects.exists())
        for query in ("limit=101", "offset=-1", "type=X", "limit=1&limit=2", "unknown=1",
                      "from_date=2026-01-01&to_date=2025-12-31"):
            self.assertEqual(self.client.get(self.inbox + "?" + query).status_code, 400)

    def test_inbox(self):
        student = self.student()
        self.sign_in(student)
        first = self.client.post(self.inbox, self.body, format="json").data
        self.sign_in(self.admin)
        self.client.post(self.inbox, dict(type="FEEDBACK", title="UI", message="Good"), format="json")
        page = self.client.get(self.inbox, {"limit": 1}).json()
        self.assertEqual(page["counts"], {"total": 2, "feedback": 1, "issues": 1})
        self.assertTrue(page["has_more"])
        self.assertEqual(page["results"][0]["type"], "FEEDBACK")
        self.assertEqual(self.client.get(self.inbox, {"offset": 1}).json()["results"][0]["feedback_id"],
                         first["feedback_id"])
        day = timezone.localdate(first["created_at"])
        for term in ("SAVE", student.pk, "resume"):
            filtered = self.client.get(self.inbox, dict(search=term, reporter_role="student",
                                       type="ISSUE", from_date=day, to_date=day)).json()
            self.assertEqual(filtered["counts"], {"total": 1, "feedback": 0, "issues": 1})
            self.assertFalse(filtered["has_more"])

    def test_dashboard(self):
        self.sign_in(self.admin)
        self.assertEqual(self.client.get(self.dashboard).json()["placements"]["placement_percentage"], 0)
        tpo = self.staff("TPO")
        self.staff(None)
        self.staff("HoD")
        student = self.student()
        second = self.student("2412345679")
        self.student("2412345680", False)
        StudentAcademics.objects.create(reg_no=student, profile_verified=1, cgpa=8)
        now = timezone.now()
        for _ in range(2):
            job = JobPostings.objects.create(
                company_name="Test", job_title="Test", job_details={}, eligibility_criteria={},
                application_fields=[], recruitment_timeline=[], updates=[], opens_at=now-timedelta(days=1),
                closes_at=now+timedelta(days=1), status="PUBLISHED", created_by=tpo,
                created_at=now, updated_at=now, edit_allowed=False)
            StudentPlacements.objects.create(reg_no=student.pk, job=job, placed_at=now,
                                             updated_at=now, placement_details={})
        JobApplications.objects.create(job=job, reg_no=second, answers={}, status="SELECTED",
                                       status_history=[], completed_updates=[], edit_allowed=False,
                                       applied_at=now, updated_at=now)
        ProfileCorrectionRequests.objects.create(reg_no=student, reason="Test", status="PENDING", created_at=now)
        self.client.post(self.inbox, self.body, format="json")
        data = self.client.get(self.dashboard).json()
        self.assertEqual(data["total_registered"], 7)
        self.assertEqual(data["staff"], dict(registered=4, pending_role=1, hod=1, admin=1, tpo=1))
        self.assertEqual(data["students"], dict(registered=3, active=2, inactive=1,
                                               verified_active=1, registered_last_7_days=3))
        self.assertEqual(data["placements"], dict(confirmed_offers=2, placed_students=1, placement_percentage=50))
        self.assertEqual(data["jobs"]["open_now"], 2)
        self.assertEqual(data["applications"]["awaiting_confirmation"], 1)
        self.assertEqual(data["pending_corrections"], 1)
        self.assertEqual(data["feedback"]["issues"], 1)
