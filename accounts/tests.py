from unittest.mock import patch

from database.test_support import UnmanagedTestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from database.models import Degrees, EmailOtps, MasterDirectory, Programs, StudentAcademics, Students, Tpo, RegistrationBatch


class AccountTests(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, Tpo, EmailOtps, RegistrationBatch, MasterDirectory)

    def setUp(self):
        RegistrationBatch.objects.create(batch_year=2024, enabled=True)

    def post(self, path, **data):
        return APIClient().post(f"/api/accounts/{path}/", data, format="json")

    @patch("accounts.service.send_email", return_value=1)
    def test_directory_is_optional_for_student_mail(self, mail):
        for idx, address in enumerate((None, "other", "student")):
            reg = f"241234567{idx}"
            email = f"student.{reg}@muj.manipal.edu"
            if address:
                MasterDirectory.objects.create(
                    reg_no=reg, first_name="Riya", last_name="Shah", degree="BT",
                    email=f"{address}.{reg}@muj.manipal.edu", joining_year=2024)
            response = self.post("signup", email=email)
            self.assertEqual(response.status_code, 200, response.data)
            self.assertEqual(mail.call_args.args[0], email)
            student = Students.objects.get(pk=reg)
            self.assertEqual(student.name, "Riya Shah" if address == "student" else None)
            self.assertIsNone(student.studentacademics.program_id)
            self.assertIsNone(student.studentacademics.lateral_entry)
            self.assertIsNone(student.studentacademics.education_gap_years)
            self.assertIsNone(student.studentacademics.active_backlogs)
            self.assertIsNone(student.studentacademics.total_backlogs)
            self.assertEqual(student.studentacademics.admission_year, 2024)
        self.assertEqual(mail.call_count, 3)

    @patch("accounts.mailer.requests.post")
    def test_mail_provider_auth_and_rejections(self, post):
        from accounts.mailer import send_email
        with self.settings(SENDER_API_KEY=" Bearer sample-key "):
            response = post.return_value
            response.status_code = 401
            with self.assertLogs("accounts.mailer", level="ERROR") as log:
                self.assertFalse(send_email("test@example.com", "Reset", "secret"))
            self.assertIn("401", log.output[0])
            self.assertNotIn("sample-key", log.output[0])
            self.assertEqual(post.call_args.kwargs["headers"]["Authorization"], "Bearer sample-key")
            response.status_code = 202
            response.json.return_value = {"success": False}
            with self.assertLogs("accounts.mailer", level="ERROR"):
                self.assertFalse(send_email("test@example.com", "Reset", "secret"))
            response.json.return_value = {"success": True}
            self.assertTrue(send_email("test@example.com", "Reset", "secret"))

    @patch("accounts.service.send_email", return_value=0)
    def test_failed_student_mail_allows_retry_without_directory(self, mail):
        email = "student.2412345678@muj.manipal.edu"
        self.assertEqual(self.post("signup", email=email).status_code, 503)
        self.assertFalse(Students.objects.exists())
        self.assertFalse(StudentAcademics.objects.exists())
        mail.return_value = 1
        self.assertEqual(self.post("signup", email=email).status_code, 200)

    @patch("accounts.service.send_email", return_value=1)
    def test_directory_query_failure_does_not_abort_signup(self, mail):
        from django.db import connection

        def unavailable(*args):
            with connection.cursor() as cursor:
                cursor.execute("SELECT reg_no FROM missing_test_directory")

        email = "student.2412345678@muj.manipal.edu"
        with patch("accounts.service._master_student_details", side_effect=unavailable):
            with self.assertLogs("accounts.service", level="WARNING"):
                response = self.post("signup", email=email)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(mail.call_args.args[0], email)
        self.assertIsNone(Students.objects.get(email=email).name)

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
        for role, stored in [("TPO", "TPO"), ("HOD", "HoD")]:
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
                self.assertEqual(prompt["available_roles"], ["TPO", "HOD"])
                key = prompt["role_selection_token"]
                for forbidden in ("Admin", "TPO Admin"):
                    bad = self.post("select-role", role=forbidden, role_selection_token=key)
                    self.assertEqual(bad.status_code, 400)
                self.assertIsNone(Tpo.objects.get(email=email).role)
                resumed = self.post("login", email=email, password=password).data
                self.assertTrue(resumed["role_selection_required"])
                self.assertEqual(resumed["available_roles"], ["TPO", "HOD"])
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

    @patch("accounts.service.send_email", return_value=1)
    def test_reset_requires_matching_active_student_email(self, mail):
        from django.utils import timezone

        email = "riya.2412345678@muj.manipal.edu"
        directory_only = "aman.2412345679@muj.manipal.edu"
        MasterDirectory.objects.create(reg_no="2412345679", email=directory_only,
                                       first_name="Aman", last_name="Roy", degree="BT", joining_year=2024)
        student = Students.objects.create(reg_no="2412345678", email=email, is_active=False,
                                          created_at=timezone.now(), password="test")
        inactive = self.post("resetpw", email=email)
        self.assertEqual(inactive.status_code, 200)
        student.is_active = True
        student.save(update_fields=["is_active"])
        for address in (directory_only, "unknown.2412345680@muj.manipal.edu",
                        "other.2412345678@muj.manipal.edu"):
            with self.subTest(address=address):
                response = self.post("resetpw", email=address)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.data, inactive.data)
        mail.assert_not_called()
        self.assertFalse(EmailOtps.objects.exists())

        valid = self.post("resetpw", email=f" {email.upper()} ")
        self.assertEqual(valid.status_code, 200)
        self.assertEqual(valid.data, inactive.data)
        mail.assert_called_once()
        self.assertEqual(mail.call_args.args[0], email)
        self.assertEqual(EmailOtps.objects.get().email, email)

    @patch("accounts.service.send_email")
    def test_unrecognized_domains(self, mail):
        for email in ["a@jaipur.manipal.edu.example", "a@example.com", "a@@jaipur.manipal.edu"]:
            self.assertEqual(self.post("signup", email=email).status_code, 400)
            self.assertEqual(self.post("resetpw", email=email).status_code, 200)
            self.assertEqual(self.post("validateotp", email=email, otp="1123456").status_code, 400)
            response = self.post("newpw", email=email, otp="1123456", new_password="River!Cobalt8592")
            self.assertEqual(response.status_code, 400)
        mail.assert_not_called()

    @patch("accounts.service._master_student_details", return_value=(None, None, None))
    @patch("accounts.service.send_email", return_value=1)
    def test_registration_batches(self, mail, directory):
        from unittest.mock import Mock
        url = "/api/tpo/registration-batches/"
        staff = Tpo.objects.create(name="Officer", email="staff@jaipur.manipal.edu", role="TPO")
        client = APIClient()
        self.assertEqual(client.get(url).status_code, 401)
        client.force_authenticate(user=Mock(is_authenticated=True),
                                  token={"role": "student", "user_id": "2412345678"})
        self.assertEqual(client.post(url, {}, format="json").status_code, 403)
        client.force_authenticate(user=Mock(is_authenticated=True),
                                  token={"role": "tpo", "user_id": staff.pk})

        def switch(year, enabled):
            return client.post(url, {"batch_year": year, "enabled": enabled}, format="json")

        self.assertEqual(switch(2022, True).status_code, 400)
        self.assertEqual(switch(2100, True).status_code, 400)
        self.assertEqual(switch(2023, "false").status_code, 400)
        self.assertEqual(self.post("signup", email="a.2212345678@muj.manipal.edu").status_code, 400)
        for year in [2023, 2025, 2026]:
            with self.subTest(year=year):
                reg = str(year)[2:] + "12345678"
                email = f"student.{reg}@muj.manipal.edu"
                self.assertEqual(self.post("signup", email=email).status_code, 400)
                self.assertEqual(switch(year, True).status_code, 200)
                self.assertEqual(self.post("signup", email=email.upper()).status_code, 200)
                self.assertEqual(StudentAcademics.objects.get(pk=reg).admission_year, year)
                self.assertEqual(switch(year, False).status_code, 200)
                self.assertEqual(self.post("signup", email=email.replace("78@", "79@")).status_code, 400)
                self.assertEqual(self.post("resetpw", email=email).status_code, 200)
                self.assertEqual(mail.call_args.args[0], email)
        self.assertIn({"batch_year": 2023, "enabled": False}, client.get(url).data)
        directory.return_value = ("Test", None, 2023)
        self.assertEqual(self.post("signup", email="test.2411111111@muj.manipal.edu").status_code, 200)
        self.assertIsNone(Students.objects.get(pk="2411111111").name)
        self.assertEqual(StudentAcademics.objects.get(pk="2411111111").admission_year, 2024)
