from datetime import timedelta

from django.db import connection
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.Auth import generate_token
from admin.models import Feedback
from database.models import (Degrees, ProfileCorrectionRequests, Programs, RegistrationBatch,
                             SemesterSetting, StudentAcademics, StudentSemesterResults, Students, Tpo)
from placements.test_lifecycle import PlacementFixture


class PlacementOptionsTests(PlacementFixture):
    tables = PlacementFixture.tables + (ProfileCorrectionRequests, Feedback, RegistrationBatch)
    options = "/api/tpo/options/"
    search = "/api/tpo/students/options/"
    reports = "/api/tpo/reports/"

    def test_program_search_and_visibility(self):
        d = Degrees.objects.create(degree_name="Technology", degree_code="BT", level="UG")
        active = Programs.objects.create(degree=d, course_name="Computing", specialization="Data Science",
                                         mode="Regular", is_active=True)
        Programs.objects.create(degree=d, course_name="Legacy", mode="Online", is_active=False)
        staff_url = "/api/tpo/programs/options/"
        student_url = "/api/biodata/options/"
        for client, url in ((self.student, student_url), (self.staff, staff_url)):
            found = client.get(url, {"degree_id": d.pk, "mode": "regular", "search": "DATA"}).json()
            self.assertEqual(found["programs"][0]["program_id"], active.pk)
            self.assertIn("Data Science", found["programs"][0]["label"])
            self.assertEqual(client.get(url).json()["modes"], ["Regular"])
            self.assertEqual(client.get(url, {"degree_id": d.pk + 1}).json()["programs"], [])
            for query in ("degree_id=0", "search=", "mode=x&mode=y"):
                self.assertEqual(client.get(url+"?"+query).status_code, 400)
        self.assertEqual(len(self.staff.get(staff_url+"?include_inactive=true").json()["programs"]), 2)
        self.assertEqual(self.student.get(student_url+"?include_inactive=true").status_code, 400)
        self.assertIn("CLASS_10", self.student.get(student_url).json()["qualification_types"])

    def test_semester_choices_are_scoped_to_program_and_batch(self):
        degree = Degrees.objects.create(degree_name="Engineering", degree_code="BT", level="UG")
        program = Programs.objects.create(degree=degree, course_name="Civil", mode="Regular",
                                          is_active=True, max_semesters=4)
        StudentAcademics.objects.update(program=program)
        RegistrationBatch.objects.create(batch_year=2026, enabled=False)
        for year, n, enabled in [(2024, 1, True), (2024, 2, False), (2024, 3, True), (2023, 4, True)]:
            SemesterSetting.objects.create(program=program, batch_year=year, semester=n, credits=20, enabled=enabled)
        StudentSemesterResults.objects.create(reg_no_id=self.reg, semester=1, sgpa=8)
        url = "/api/tpo/semesters/options/"
        self.assertEqual(self.staff.get(url).status_code, 400)
        data = self.staff.get(url, {"program_id": program.pk}).json()
        self.assertEqual(data["batches"], [2026, 2024, 2023])
        self.assertEqual(data["semesters"], [])
        terms = self.staff.get(url, {"program_id": program.pk, "batch_year": 2024}).json()["semesters"]
        self.assertEqual([(t["configured"], t["enabled"]) for t in terms],
                         [(True, True), (True, False), (True, True), (False, False)])
        profile = self.student.get("/api/biodata/options/").json()
        self.assertEqual(profile["current_program_id"], program.pk)
        self.assertEqual([t["semester"] for t in profile["available_semesters"]], [3])
        self.assertEqual(self.student.get("/api/biodata/options/?batch_year=2023").status_code, 400)
        Programs.objects.update(is_active=False)
        self.assertEqual(self.staff.get(url, {"program_id": program.pk}).status_code, 404)

    def test_form_and_report_choices_are_accepted(self):
        url = "/api/tpo/forms/options/"
        options = self.staff.get(url, {"job_id": self.job}).json()
        self.assertEqual(options["used_field_ids"], ["skill"])
        field = next(item for item in options["biodata_fields"] if item["id"] == "program_id")
        self.assertEqual(field["type"], "number")
        result = self.staff.post(self.base+"updates/", {"fields": [field]}, format="json")
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(self.staff.get(url, {"job_id": self.job}).json()["used_field_ids"], ["skill", "program_id"])
        self.assertEqual(self.staff.get(url+"?job_id=0").status_code, 400)
        self.assertEqual(self.staff.get(url+"?job_id=99999").status_code, 404)
        for status in options["application_statuses"]:
            self.assertEqual(self.staff.get(self.base+"applicants/", {"status": status}).status_code, 200)
        reports = self.staff.get("/api/tpo/reports/options/").json()
        for kind in ("student", "company"):
            for group in reports[kind]["group_by"]:
                result = self.staff.post(self.reports, {"report_type": kind, "group_by": group,
                                                        "columns": reports["columns"]}, format="json")
                self.assertEqual(result.status_code, 200, result.data)

    def extra_job(self, company, status="PUBLISHED"):
        now = timezone.now()
        response = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": company, "job_title": "Analyst", "status": status,
            "job_details": {"job_type": "full_time"}, "ctc": 920000,
            "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["job_id"]

    def test_catalog_and_student_lookup(self):
        degree = Degrees.objects.create(degree_name="Technology", degree_code="BTech", level="UG")
        program = Programs.objects.create(course_name="CS", degree=degree, mode="Regular", is_active=True)
        self.extra_job(" example ")
        draft = self.extra_job("Draft only", "DRAFT")
        choices = self.staff.get(self.options).json()
        self.assertEqual(choices["companies"], ["Example"])
        self.assertEqual(choices["job_types"], ["full_time"])
        self.assertEqual(choices["batches"], [2024])
        self.assertEqual(choices["graduation_years"], [2028])
        self.assertEqual(choices["programs"][0]["program_id"], program.pk)
        self.assertEqual(choices["degrees"][0]["degree_id"], degree.pk)
        self.assertEqual(choices["jobs"][0]["job_id"], draft)
        self.assertFalse(choices["jobs"][0]["posted"])
        self.assertEqual(self.staff.get(f"/api/tpo/jobs/{draft}/options/").json()["actions"], [])
        self.assertEqual(self.staff.get("/api/tpo/jobs/999999/options/").status_code, 404)
        for term in ("stu", "2412"):
            self.assertEqual(self.staff.get(self.search, {"search": term}).json()["results"],
                             [{"name": "Student", "reg_no": self.reg}])
        for params in ({}, {"search": "a"}, {"search": "abc", "offset": -1}):
            self.assertEqual(self.staff.get(self.search, params).status_code, 400)

    def test_result_dropdown_follows_stages(self):
        self.manage("PUBLISHED", recruitment_timeline=[
            {"round_id": 10, "name": "Test"}, {"round_id": 30, "name": "Interview"}])
        for status, rid in [("SHORTLISTED", 10), ("SHORTLISTED", 30), ("SELECTED", 30)]:
            data = self.staff.get(self.base + "options/").json()
            valid = [a for a in data["actions"] if a["reg_nos"] and a["status"] != "REJECTED"]
            self.assertEqual([(a["status"], a["round_id"]) for a in valid], [(status, rid)])
            payload = {k: valid[0][k] for k in ("reg_nos", "status", "round_id")}
            self.assertEqual(self.staff.patch(self.base+"applicants/", payload, format="json").status_code, 200)
        self.manage("CLOSED")
        data = self.staff.get(self.base + "options/").json()
        self.assertEqual([a["status"] for a in data["actions"] if a["reg_nos"]], ["PLACED", "OFFER_DECLINED"])
        self.assertEqual(self.confirm().status_code, 201)
        self.assertEqual(self.staff.get(self.base + "options/").json()["candidates"], [])
        self.manage("COMPLETED")
        self.assertEqual(self.staff.get(self.base + "options/").json()["actions"], [])
        self.assertEqual(self.staff.get(self.options).json()["companies"], ["Example"])

    def test_required_update_blocks_advancement_only(self):
        self.staff.post(self.base+"updates/", {"fields": [
            {"id": "city", "label": "City", "required": True, "type": "text"}]}, format="json")
        result = self.staff.get(self.base+"options/").json()
        self.assertTrue(result["candidates"][0]["blocked_reasons"])
        self.assertEqual([a["status"] for a in result["actions"] if a["reg_nos"]], ["REJECTED"])

    def test_company_report(self):
        self.select_student()
        self.assertEqual(self.confirm().status_code, 201)
        second = self.extra_job("EXAMPLE")
        self.extra_job("Another")
        self.extra_job("Hidden", "DRAFT")
        self.base = f"/api/tpo/jobs/{second}/"
        self.student.post(f"/api/placement/jobs/{second}/apply/", {}, format="json")
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 201)
        Students.objects.create(reg_no="2412345679", email="other@muj.manipal.edu",
                                is_active=True, created_at=timezone.now())
        def report(**filters):
            return self.staff.post(self.reports, {"report_type": "company", "filters": filters}, format="json")
        data = report().json()
        self.assertEqual([(g["company_name"], g["total_placements"]) for g in data["grouped_statistics"]],
                         [("Another", 0), ("Example", 2)])
        self.assertEqual(data["summary"]["placement_percentage"], 50)
        self.assertEqual(data["total_rows"], 2)
        self.assertEqual(report(companies=["example"], job_types=["full_time"]).json()["total_rows"], 1)
        self.assertEqual(report(job_ids=[second]).json()["rows"][0]["job_id"], second)
        self.assertEqual(report(companies=["Another"]).json()["rows"], [])
        self.assertEqual(report(min_ctc=999999).json()["summary"]["placed_students"], 0)
        for filters in ({"companies": ["Hidden"]}, {"companies": "Example"}, {"placement_status": "UNPLACED"}):
            self.assertEqual(report(**filters).status_code, 400)

    def test_dashboard_sessions_and_permissions(self):
        with connection.cursor() as cursor:
            cursor.execute("CREATE TEMP TABLE revoked_access_tokens (jti varchar(128) PRIMARY KEY)")
        Students.objects.update(last_login=timezone.now())
        def session(account):
            role = "student" if isinstance(account, Students) else "tpo"
            client = APIClient()
            client.credentials(HTTP_AUTHORIZATION="Bearer " + generate_token(account.pk, role, account))
            return client
        student = session(Students.objects.get(pk=self.reg))
        tpo = session(Tpo.objects.get(role="TPO"))
        admin, hod = [session(Tpo.objects.create(name=r, email=f"{r}@jaipur.manipal.edu", role=r))
                      for r in ("Admin", "HoD")]
        for path, owner in [("/api/dash/student/", student), ("/api/dash/tpo/", tpo),
                            ("/api/admin/dashboard/", admin), ("/api/admin/feedback/", admin),
                            (self.options, tpo), (self.base+"options/", tpo), (self.search+"?search=stu", tpo),
                            ("/api/biodata/options/", student), ("/api/tpo/programs/options/", tpo),
                            ("/api/tpo/forms/options/", tpo), ("/api/tpo/reports/options/", tpo)]:
            self.assertEqual(APIClient().get(path).status_code, 401)
            for client in (student, tpo, admin, hod):
                self.assertEqual(client.get(path).status_code, 200 if client is owner else 403, path)
        for query in ("batch_year=x", "degree_id=0", "from_date=2026-04-01&to_date=2026-01-01"):
            self.assertEqual(tpo.get("/api/dash/tpo/?" + query).status_code, 400)
        self.select_student()
        for confirmed in (0, 1):
            if confirmed:
                self.assertEqual(self.confirm().status_code, 201)
            stats = student.get("/api/dash/student/").json()["placement_statistics"]
            self.assertEqual(stats["awaiting_placement_confirmation"], 1-confirmed)
            self.assertEqual(stats["confirmed_offers"], confirmed)
            self.assertEqual(tpo.get("/api/dash/tpo/?batch_year=2024").json()["students"]["total_placed"], confirmed)
            overview = admin.get("/api/admin/dashboard/").json()
            self.assertEqual(overview["placements"]["placed_students"], confirmed)
            self.assertEqual(overview["applications"]["awaiting_confirmation"], 1-confirmed)
