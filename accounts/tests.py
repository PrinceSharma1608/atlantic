from unittest.mock import patch

from database.test_support import UnmanagedTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from database.models import Degrees, EmailOtps, Programs, StudentAcademics, Students, Tpo


class AccountTests(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, Tpo, EmailOtps)

    def post(self, path, **data):
        return APIClient().post(f"/api/accounts/{path}/", data, format="json")

    @patch("accounts.service._master_student_details", return_value=(None, None, None))
    @patch("accounts.service.send_email", return_value=1)
    @patch("accounts.service.secrets.randbelow", return_value=123456)
    def test_registration_and_reset(self, random_number, mail, directory):
        for email, role in [
            ("test.2412345678@muj.manipal.edu", "student"),
            ("staff.member@jaipur.manipal.edu", "tpo"),
        ]:
            with self.subTest(role=role):
                response = self.post("signup", email=email.upper(), role="ADMIN")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(self.post("signup", email=email).status_code, 409)
                self.assertEqual(self.post("resetpw", email=email).status_code, 200)
                self.assertEqual(mail.call_args.args[0], email)
                data = dict(email=email, otp="1123456")
                self.assertEqual(self.post("validateotp", **data).status_code, 200)
                data["new_password"] = "River!Cobalt8592"
                self.assertEqual(self.post("newpw", **data).status_code, 200)
                self.assertEqual(self.post("newpw", **data).status_code, 400)
                login = self.post("login", email=email, password=data["new_password"])
                self.assertEqual(login.data["role"], role)
        directory.assert_called_once()
        self.assertEqual(Students.objects.count(), 1)
        self.assertIsNone(Tpo.objects.get().role)
        self.assertTrue(login.data["role_selection_required"])
        self.assertNotIn("token", login.data)

    @patch("accounts.service.generate_password", return_value="Temporary!7284")
    @patch("accounts.service.send_email", return_value=1)
    def test_staff_role_selection(self, mail, temporary):
        for role, stored in [("TPO", "TPO"), ("HOD", "HoD"), ("Admin", "Admin")]:
            with self.subTest(role=role):
                email = f"{role.lower()}@jaipur.manipal.edu"
                self.assertEqual(self.post("signup", email=email, role="Admin").status_code, 200)
                self.assertIsNone(Tpo.objects.get(email=email).role)
                login = self.post("login", email=email, password=temporary.return_value).data
                self.assertNotIn("token", login)
                challenge = login["password_change_token"]
                wrong = self.post("select-role", role=role, role_selection_token=challenge)
                self.assertIn(wrong.status_code, (401, 403))
                password = "Cobalt!8234River"
                prompt = self.post("change-password", password_change_token=challenge,
                                   new_password=password).data
                self.assertNotIn("token", prompt)
                self.assertEqual(prompt["available_roles"], ["TPO", "HOD", "Admin"])
                key = prompt["role_selection_token"]
                bad = self.post("select-role", role="TPO Admin", role_selection_token=key)
                self.assertEqual(bad.status_code, 400)
                resumed = self.post("login", email=email, password=password).data
                self.assertTrue(resumed["role_selection_required"])
                selected = self.post("select-role", role=role, role_selection_token=key)
                self.assertEqual(selected.status_code, 200)
                self.assertEqual(AccessToken(selected.data["token"])["staff_role"], role)
                replay = self.post("select-role", role="Admin",
                                   role_selection_token=resumed["role_selection_token"])
                self.assertIn(replay.status_code, (401, 403))
                self.assertEqual(Tpo.objects.get(email=email).role, stored)
                self.assertEqual(self.post("login", email=email, password=password).data["staff_role"], role)

    @patch("accounts.service.generate_password", return_value="Temporary!7284")
    @patch("accounts.service.send_email", return_value=1)
    @patch("accounts.service._master_student_details", return_value=(None, None, None))
    def test_student_skips_staff_role_selection(self, directory, mail, temporary):
        email = "test.2412345678@muj.manipal.edu"
        self.post("signup", email=email)
        login = self.post("login", email=email, password=temporary.return_value)
        self.assertTrue(login.data["password_change_required"])
        self.assertNotIn("token", login.data)
        denied = self.post("select-role", role="Admin",
                           role_selection_token=login.data["password_change_token"])
        self.assertIn(denied.status_code, (401, 403))
        response = self.post("change-password", password_change_token=login.data["password_change_token"],
                             new_password="Cobalt!8234River")
        self.assertEqual(AccessToken(response.data["token"])["role"], "student")
        self.assertNotIn("role_selection_token", response.data)
        self.assertFalse(Tpo.objects.exists())
        self.assertTrue(StudentAcademics.objects.filter(reg_no_id="2412345678").exists())

    @patch("accounts.Auth.is_revoked", return_value=False)
    @patch("placements.views.get_all_jobs", return_value=[])
    @patch("dash.views.get_student_dashboard", return_value={})
    def test_returning_student_access_and_password_rotation(self, dashboard, jobs, revoked):
        from django.contrib.auth.hashers import make_password
        from django.utils import timezone

        email = "test.2412345678@muj.manipal.edu"
        password = "Cobalt!8234River"
        Students.objects.create(
            reg_no="2412345678", email=email, password=make_password(password),
            is_active=True, created_at=timezone.now(), last_login=timezone.now(),
        )
        login = self.post("login", email=email, password=password)
        self.assertFalse(login.data["first_login"])
        self.assertNotIn("role_selection_required", login.data)
        token = login.data["token"]
        self.assertNotIn("staff_role", AccessToken(token))
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        for path in ("/api/biodata/degrees/", "/api/placement/jobs/", "/api/dash/student/"):
            self.assertEqual(client.get(path).status_code, 200, path)
        dashboard.assert_called_once_with("2412345678")
        jobs.assert_called_once()
        for path in ("/api/tpo/jobs/", "/api/dash/tpo/"):
            self.assertEqual(client.get(path).status_code, 403, path)

        changed = client.post("/api/accounts/change-password/", {
            "current_password": password, "new_password": "BlueSky!8234Trail",
        }, format="json")
        self.assertEqual(changed.data["role"], "student")
        self.assertEqual(client.get("/api/biodata/degrees/").status_code, 401)
        client.credentials(HTTP_AUTHORIZATION="Bearer " + changed.data["token"])
        self.assertEqual(client.get("/api/biodata/degrees/").status_code, 200)

    @patch("accounts.service.send_email", return_value=0)
    def test_failed_delivery_rolls_back_staff_registration(self, mail):
        self.assertEqual(self.post("signup", email="staff@jaipur.manipal.edu").status_code, 503)
        self.assertFalse(Tpo.objects.exists())

    @patch("accounts.service.send_email")
    def test_unrecognized_domains(self, mail):
        for email in ["a@jaipur.manipal.edu.example", "a@example.com", "a@@jaipur.manipal.edu"]:
            self.assertEqual(self.post("signup", email=email).status_code, 400)
            self.assertEqual(self.post("resetpw", email=email).status_code, 200)
            self.assertEqual(self.post("validateotp", email=email, otp="1123456").status_code, 400)
            response = self.post("newpw", email=email, otp="1123456", new_password="River!Cobalt8592")
            self.assertEqual(response.status_code, 400)
        mail.assert_not_called()
