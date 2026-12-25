"""Placement lifecycle checks against isolated unmanaged tables, with synthetic users."""

from datetime import timedelta
from unittest.mock import Mock

from django.utils import timezone
from rest_framework.test import APIClient

from database.models import (
    Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
    StudentPersonal, StudentQualifications, Tpo, Notifications, JobPostings,
    JobApplications, StudentPlacements, Files, StudentResumes, QualificationDocuments, SemesterSetting,
)
from database.test_support import UnmanagedTestCase


class PlacementFixture(UnmanagedTestCase):
    tables = (Degrees, Programs, Students, StudentAcademics, StudentSemesterResults,
              StudentPersonal, StudentQualifications, Tpo, Notifications, JobPostings,
              JobApplications, StudentPlacements, Files, StudentResumes, QualificationDocuments, SemesterSetting)
    reg = "2412345678"

    def actor(self, role, pk):
        client = APIClient()
        client.force_authenticate(user=Mock(is_authenticated=True),
                                  token={"role": role, "user_id": pk})
        return client

    def setUp(self):
        now = timezone.now()
        staff = Tpo.objects.create(name="Staff", email="staff@jaipur.manipal.edu", role="TPO")
        self.staff = self.actor("tpo", staff.pk)
        self.student = self.actor("student", self.reg)
        Students.objects.create(reg_no=self.reg, name="Student", email="a.2412345678@muj.manipal.edu",
                                is_active=True, created_at=now)
        StudentAcademics.objects.create(
            reg_no_id=self.reg, admission_year=2024, graduation_year=2028,
            active_backlogs=0, total_backlogs=0, lateral_entry=False,
            education_gap_years=0, profile_verified=0,
        )
        response = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": "Example", "job_title": "Engineer", "ctc": 800000,
            "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(),
            "application_fields": [{"id": "skill", "type": "text", "label": "Skill"}],
            "recruitment_timeline": [{"round_id": 1, "name": "Interview"}],
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.job = response.data["job_id"]
        self.base = f"/api/tpo/jobs/{self.job}/"
        self.app = f"/api/placement/applications/{self.job}/"
        self.apply_url = f"/api/placement/jobs/{self.job}/apply/"
        self.manage("PUBLISHED", edit_allowed=True)
        applied = self.student.post(self.apply_url, {"answers": {"skill": "Python"}}, format="json")
        self.assertEqual(applied.status_code, 201, applied.data)
        self.assertEqual(applied.data["status"], "APPLIED")

    def manage(self, status, **fields):
        result = self.staff.patch(self.base + "manage/", {"status": status, **fields}, format="json")
        self.assertEqual(result.status_code, 200, result.data)

    def stage(self, status, **fields):
        return self.staff.patch(self.base + "applicants/", {
            "reg_nos": [self.reg], "status": status, **fields,
        }, format="json")

    def select_student(self):
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 200)
        self.assertEqual(self.stage("SELECTED").status_code, 200)

    def confirm(self, **fields):
        return self.staff.post(self.base + "placements/", {
            "placements": [{"reg_no": self.reg, **fields}],
        }, format="json")


class PlacementFlowTests(PlacementFixture):
    def test_staff_evidence_is_scoped_to_owned_qualification_files(self):
        from unittest.mock import patch
        now = timezone.now()
        q = StudentQualifications.objects.create(
            reg_no_id=self.reg, qualification_type="CLASS_10", updated_at=now, verified=0,
        )
        file = Files.objects.create(file_ref="sample", file_name="test.pdf", uploaded_at=now,
                                    uploaded_by_student_id=self.reg)
        url = f"/api/tpo/students/{self.reg}/qualifications/{q.pk}/documents/{file.pk}/"
        self.assertEqual(self.staff.get(url).status_code, 404)
        QualificationDocuments.objects.create(qualification=q, file=file)
        self.assertEqual(self.student.get(url).status_code, 403)
        self.assertEqual(self.staff.get(url.replace(self.reg, "2412345679")).status_code, 404)
        with patch("utils.storage.file_exists", return_value=True), patch(
            "utils.storage.get_file_url", return_value="https://example.org/test.pdf"
        ):
            self.assertEqual(self.staff.get(url).data["url"], "https://example.org/test.pdf")

    def test_student_activity_matches_visible_feed_and_published_jobs(self):
        from utils.notifications import send_notification
        url = "/api/biodata/activity/"
        notice = send_notification(title="Notice", message="New", type="ANNOUNCEMENT",
                                   recipients={"reg_nos": [self.reg]})
        update = send_notification(title="Update", message="New", recipients={"all": True})
        send_notification(title="Private", message="Hidden", type="ANNOUNCEMENT",
                          recipients={"reg_nos": ["2499999999"]})
        self.assertEqual(self.staff.get(url).status_code, 403)
        self.assertEqual(self.student.get(url).data, {
            "notifications": update.pk, "announcements": notice.pk, "jobs": [self.job],
        })
        dashboard = self.student.get("/api/dash/student/").data
        self.assertEqual([row["notification_id"] for row in dashboard["announcements"]], [notice.pk])
        feed = self.student.get("/api/notifications/", {"type": "ANNOUNCEMENT"}).data
        self.assertEqual([row["notification_id"] for row in feed["notifications"]], [notice.pk])
        self.manage("CLOSED")
        self.assertEqual(self.student.get(url).data["jobs"], [])

    def test_profile_progress_at_halfway(self):
        url = "/api/biodata/progress/"
        personal = StudentPersonal.objects.create(
            reg_no_id=self.reg, gender="Female", phone_no="9876543210",
        )
        progress = self.student.get(url).data
        self.assertEqual((progress["completed"], progress["total"]), (5, 12))
        personal.personal_email = "student@example.org"
        personal.save()
        progress = self.student.get(url).data
        self.assertEqual(progress["completed"], 6)
        dashboard = self.student.get("/api/dash/student/").data
        self.assertEqual(dashboard["student_overview"]["profile_completion"], 50)
        self.assertEqual(dashboard["profile_completion"]["completed_keys"], progress["completed_keys"])
        self.assertEqual(dashboard["profile_completion"]["missing_fields"], progress["missing_fields"])
        self.assertEqual(self.staff.get(url).status_code, 403)


    def test_only_school_qualifications_are_unique(self):
        url = "/api/biodata/qualifications/"
        for kind in ("OTHER", "DIPLOMA", "CLASS_10", "CLASS_12"):
            for idx in (1, 2):
                doc = Files.objects.create(file_ref=f"{kind}-{idx}", file_name="marks.pdf",
                                           uploaded_by_student_id=self.reg, uploaded_at=timezone.now())
                response = self.student.post(url, {"qualification_type":kind,
                    "qualification_title":f"Record {idx}", "file_ids":[doc.pk]}, format="json")
                expected = 400 if idx == 2 and kind.startswith("CLASS_") else 200
                self.assertEqual(response.status_code, expected, response.data)
        self.assertEqual(len(self.student.get(url).data), 6)

    def test_insert_between_rounds_and_freeze_sequence_after_selection(self):
        first = {"round_id": 10, "name": "Test"}
        middle = {"round_id": 15, "name": "Discussion"}
        last = {"round_id": 20, "name": "Interview"}
        self.manage("PUBLISHED", recruitment_timeline=[first, last])
        self.assertEqual(self.stage("SHORTLISTED", round_id=10).status_code, 200)
        self.manage("PUBLISHED", recruitment_timeline=[first, middle, last])
        self.assertEqual(self.stage("SHORTLISTED", round_id=20).status_code, 400)
        for rid in (15, 20):
            self.assertEqual(self.stage("SHORTLISTED", round_id=rid).status_code, 200)
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        extended = [first, middle, last, {"round_id": 30, "name": "Another"}]
        for status in ("SELECTED", "PLACED"):
            self.assertEqual(self.staff.patch(self.base+"manage/", {
                "recruitment_timeline": extended}, format="json").status_code, 400)
            if status == "SELECTED":
                self.manage("CLOSED", recruitment_timeline=[first, middle, dict(last, description="Lab 2")])
                self.assertEqual(self.confirm().status_code, 201)

    def test_required_updates_block_completion_until_answered(self):
        self.select_student()
        self.assertEqual(self.confirm().status_code, 201)
        response = self.staff.post(self.base + "updates/", {"fields": [
            {"id": "city", "label": "City", "type": "text", "required": True}
        ]}, format="json")
        self.manage("CLOSED")
        self.assertEqual(self.staff.patch(self.base+"manage/", {"status": "COMPLETED"},
                                          format="json").status_code, 400)
        update_url = self.app + "updates/"
        self.assertEqual(self.student.get(update_url).data["total_pending_updates"], 1)
        self.assertEqual(self.student.post(update_url, {
            "update_id": response.data["update_id"], "answers": {"city":"Jaipur"}
        }, format="json").status_code, 200)
        self.manage("COMPLETED")

    def test_historical_answers_and_numeric_verification(self):
        StudentAcademics.objects.update(profile_verified=1, cgpa=None, verified_at=timezone.now())
        self.manage("PUBLISHED", eligibility_criteria={"require_verified_profile": True})
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)
        self.assertEqual(self.student.get("/api/biodata/academic/").data["profile_verified"], 0)
        self.assertEqual(self.student.get("/api/dash/student/").data["verification"]["profile_verified"], 0)
        self.assertEqual(self.staff.get("/api/dash/tpo/").data["students"]["total_verified"], 0)
        now = timezone.now()
        result = self.staff.post("/api/tpo/jobs/create/", {
            "company_name":"Example", "job_title":"QA", "status":"PUBLISHED", "edit_allowed":True,
            "opens_at": (now-timedelta(days=1)).isoformat(), "closes_at": (now+timedelta(days=1)).isoformat(),
            "application_fields":[{"id":key,"label":key,"source":"biodata","field":key}
                                  for key in ("name","profile_verified")],
        }, format="json")
        job = result.data["job_id"]
        apply = f"/api/placement/jobs/{job}/apply/"
        details = f"/api/placement/applications/{job}/"
        flag = self.student.get(apply).data["application_fields"][1]
        self.assertEqual((flag["type"], flag["value"], flag["readonly"]), ("number", 0, True))
        self.assertIs(type(flag["value"]), int)
        self.assertEqual(self.student.post(apply, {}, format="json").status_code, 201)
        Students.objects.update(name="Corrected")
        StudentAcademics.objects.update(cgpa=8, profile_verified=1)
        self.assertEqual(self.student.patch(details, {"action":"EDIT","answers":{"name":"Corrected"}},
                                           format="json").status_code, 200)
        for path in (apply, details):
            fields = self.student.get(path).data["application_fields"]
            self.assertEqual([f["value"] for f in fields], ["Student", 0])
        self.assertEqual(self.student.get(details).data["answers"], {"name":"Student","profile_verified":0})

    def test_dashboard_queries_do_not_grow_per_open_job(self):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        def create(i):
            now = timezone.now()
            result = self.staff.post("/api/tpo/jobs/create/", {
                "company_name":"Example", "job_title":str(i), "status":"PUBLISHED",
                "opens_at": (now-timedelta(days=1)).isoformat(),
                "closes_at": (now+timedelta(days=1)).isoformat(),
                "eligibility_criteria": {"require_resume":True} if i%2 else {},
            }, format="json")
            self.assertEqual(result.status_code, 201)
        create(1)
        with CaptureQueriesContext(connection) as few:
            self.student.get("/api/dash/student/")
        for i in range(2, 10):
            create(i)
        with CaptureQueriesContext(connection) as many:
            data = self.student.get("/api/dash/student/").data
        self.assertEqual(data["job_statistics"]["eligible_jobs"], 4)
        self.assertEqual(len(few), len(many))

    def test_pending_verification_is_application_only(self):
        now = timezone.now()
        criteria = {"allow_unverified_students": True, "min_cgpa": 7, "min_10th_percentage": 70,
                    "require_verified_profile": True, "require_verified_documents": True,
                    "require_resume": True}
        response = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": "Example", "job_title": "Analyst", "status": "PUBLISHED",
            "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(), "eligibility_criteria": criteria,
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        job = response.data["job_id"]
        self.base = f"/api/tpo/jobs/{job}/"
        url = f"/api/placement/jobs/{job}/apply/"
        StudentAcademics.objects.update(cgpa=8)
        grade = StudentQualifications.objects.create(reg_no_id=self.reg, qualification_type="CLASS_10",
                                                     percentage=75, verified=0, updated_at=now)
        doc = Files.objects.create(file_ref="test", file_name="test.pdf", uploaded_at=now,
                                   uploaded_by_student_id=self.reg)
        self.assertEqual(self.student.get(url).status_code, 403)
        QualificationDocuments.objects.create(qualification=grade, file=doc)
        self.assertEqual(self.student.get(url).status_code, 403)
        StudentResumes.objects.create(reg_no_id=self.reg, file=doc)
        self.assertTrue(self.student.get(url).data["can_apply"])
        self.assertIn(job, [r["job_id"] for r in self.student.get("/api/dash/student/").data["recommended_jobs"]])
        StudentAcademics.objects.update(cgpa=6)
        self.assertEqual(self.student.post(url, {}, format="json").status_code, 403)
        StudentAcademics.objects.update(cgpa=8)
        StudentQualifications.objects.update(percentage=60)
        self.assertEqual(self.student.post(url, {}, format="json").status_code, 403)
        StudentQualifications.objects.update(percentage=75)
        self.assertEqual(self.student.post(url, {}, format="json").status_code, 201)
        self.assertEqual(self.stage("SELECTED").status_code, 400)
        StudentAcademics.objects.update(profile_verified=1)
        StudentQualifications.objects.update(verified=1)
        self.assertEqual(self.stage("SELECTED").status_code, 200)

    def test_verification_checkbox_is_boolean_and_optional(self):
        self.manage("PUBLISHED", eligibility_criteria={"allow_unverified_students": False})
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)
        self.assertEqual(self.staff.patch(self.base + "manage/", {
            "eligibility_criteria":{"allow_unverified_students":"true"}}, format="json").status_code, 400)
        self.manage("PUBLISHED", eligibility_criteria={"allow_unverified_students": True})
        self.assertEqual(self.student.get(self.apply_url).status_code, 200)
        self.manage("PUBLISHED", eligibility_criteria={})
        self.assertEqual(self.student.get(self.apply_url).status_code, 200)

    def test_timeline_order_and_descriptions(self):
        first = {"round_id": 10, "name": "Test", "date": "2030-08-03T10:00:00+05:30",
                 "description": "Bring your student ID."}
        second = {"round_id": 20, "name": "Interview", "date": "2030-08-03T06:00:00Z"}
        def create(rounds):
            return self.staff.post("/api/tpo/jobs/create/", {
                "company_name": "Example", "job_title": "Analyst", "recruitment_timeline": rounds,
            }, format="json")
        for rounds in ([second, first], [first, {**second, "date":"2030-08-03T04:00:00Z"}],
                       [first, {"round_id": 15, "name":"Review"}, {**second, "date":"2030-08-02"}],
                       [{**first, "description": ["bad"]}], [first, first]):
            self.assertEqual(create(rounds).status_code, 400)
            self.assertEqual(self.staff.patch(self.base+"manage/", {"recruitment_timeline": rounds},
                                              format="json").status_code, 400)
        valid = [first, second]
        self.assertEqual(create(valid).status_code, 201)
        self.manage("PUBLISHED", recruitment_timeline=valid)
        self.assertEqual(self.student.get(self.app).data["recruitment_timeline"], valid)
        self.assertEqual(self.stage("SHORTLISTED", round_id=20).status_code, 400)
        self.assertEqual(self.stage("SHORTLISTED", round_id=10).status_code, 200)
        self.assertEqual(self.student.get(self.app).data["current_round"]["description"], first["description"])
        self.assertEqual(self.staff.patch(self.base+"manage/", {"recruitment_timeline": [
            {"round_id": 5, "name": "Inserted"}, first, second]}, format="json").status_code, 400)

    def test_school_cutoff_aliases_on_create_and_edit(self):
        now = timezone.now()
        created = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": "Example", "job_title": "Analyst", "status": "PUBLISHED",
            "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(),
            "eligibility_criteria": {"min10th_percentage": 70, "min12th_percentage": 80},
        }, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        job = created.data["job_id"]
        manage = f"/api/tpo/jobs/{job}/manage/"
        apply = f"/api/placement/jobs/{job}/apply/"
        self.assertEqual(self.staff.get(manage).data["eligibility_criteria"],
                         {"min_10th_percentage": 70, "min_12th_percentage": 80})
        for level in ("CLASS_10", "CLASS_12"):
            StudentQualifications.objects.create(
                reg_no_id=self.reg, qualification_type=level, percentage=75,
                verified=1, updated_at=now)
        self.assertEqual(self.student.get(apply).status_code, 403)
        for tenth, expected in [(76, 403), (75, 200)]:
            edited = self.staff.patch(manage, {"eligibility_criteria": {
                "min10th_percentage": tenth, "min12th_percentage": 75, "min_12th_percentage": 75,
            }}, format="json")
            self.assertEqual(edited.status_code, 200, edited.data)
            self.assertEqual(self.student.get(apply).status_code, expected)

    def test_invalid_school_cutoffs_are_rejected(self):
        for criteria in (
            {"min10th_percentage": 65, "min_10th_percentage": 80},
            {"min12th_percentage": 101}, {"min10th_percentage": -1},
            {"min10th_percentage": True}, {"min11th_percentage": 50},
        ):
            with self.subTest(criteria=criteria):
                response = self.staff.patch(self.base + "manage/",
                    {"eligibility_criteria": criteria}, format="json")
                self.assertEqual(response.status_code, 400, response.data)
        self.assertEqual(self.staff.get(self.base + "manage/").data["eligibility_criteria"], {})

    def test_selection_confirmation_and_readback(self):
        self.assertEqual(self.stage("SELECTED").status_code, 400)
        self.assertEqual(self.confirm().status_code, 400)
        self.select_student()
        before = self.student.get("/api/dash/student/").data["placement_statistics"]
        self.assertEqual(before["awaiting_placement_confirmation"], 1)
        self.assertFalse(before["is_placed"])
        self.assertFalse(StudentPlacements.objects.exists())
        result = self.confirm(ctc=910000, stipend=20000, placement_details={"city": "Jaipur"})
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(self.confirm().status_code, 400)
        self.assertEqual(self.stage("OFFER_DECLINED").status_code, 400)
        self.assertEqual(StudentPlacements.objects.count(), 1)
        self.assertEqual(JobApplications.objects.get().status, "PLACED")
        self.assertEqual(self.student.get(self.app).data["status"], "PLACED")
        self.assertEqual(self.staff.get(self.base + "applicants/?status=PLACED").data["total_applications"], 1)
        offers = self.student.get("/api/placement/my-placements/").data
        self.assertTrue(offers["is_placed"])
        self.assertEqual(offers["highest_ctc"], 910000)
        self.assertEqual(offers["placements"][0]["stipend"], 20000)
        dashboard = self.student.get("/api/dash/student/").data
        self.assertEqual(dashboard["placement_statistics"]["awaiting_placement_confirmation"], 0)
        self.assertEqual(dashboard["placement_offers"][0]["ctc"], 910000)
        self.assertEqual(self.staff.get(self.base + "placements/").data["rows"][0]["ctc"], 910000)
        self.assertEqual(self.staff.get("/api/dash/tpo/").data["students"]["total_placed"], 1)
        report = self.staff.post("/api/tpo/reports/", {"filters": {"placement_status": "PLACED"}}, format="json")
        self.assertEqual(report.data["summary"]["placed_students"], 1)
        self.assertEqual(report.data["rows"][0]["ctc"], 910000)
        self.assertTrue(Notifications.objects.filter(title="Placement confirmed").exists())

    def test_edit_update_withdraw(self):
        self.assertEqual(self.student.post(self.apply_url, {}, format="json").status_code, 400)
        edited = self.student.patch(self.app, {"action": "EDIT", "answers": {"skill": "SQL"}}, format="json")
        self.assertEqual(edited.data["answers"]["skill"], "SQL")
        update = self.staff.post(self.base + "updates/", {
            "fields": [{"id": "location", "label": "Location", "type": "text", "required": True}]
        }, format="json")
        self.assertEqual(update.status_code, 201, update.data)
        url = self.app + "updates/"
        self.assertEqual(self.student.get(url).data["total_pending_updates"], 1)
        payload = {"update_id": update.data["update_id"], "answers": {"location": "Jaipur"}}
        self.assertEqual(self.student.post(url, payload, format="json").status_code, 200)
        self.assertEqual(self.student.post(url, payload, format="json").status_code, 400)
        self.assertEqual(self.student.patch(self.app, {"action": "WITHDRAW"}, format="json").status_code, 200)
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 400)

    def test_declined_offer_is_not_a_placement(self):
        self.select_student()
        self.assertEqual(self.stage("OFFER_DECLINED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 400)
        self.assertFalse(self.student.get("/api/placement/my-placements/").data["is_placed"])

    def test_rejected_applicant_cannot_progress(self):
        self.assertEqual(self.stage("REJECTED").status_code, 200)
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 400)
        self.assertEqual(self.confirm().status_code, 400)

    def test_no_round_selection_and_second_job_eligibility(self):
        self.manage("PUBLISHED", recruitment_timeline=[])
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 201)
        self.assertEqual(StudentPlacements.objects.get().ctc, 800000)
        now = timezone.now()
        for policy, ctc, expected in [
            ({"type": "UNPLACED_ONLY"}, 1600000, 403),
            ({"type": "PACKAGE_MULTIPLIER", "value": 2}, 1500000, 403),
            ({"type": "PACKAGE_MULTIPLIER", "value": 2}, 1600000, 201),
        ]:
            with self.subTest(policy=policy, ctc=ctc):
                created = self.staff.post("/api/tpo/jobs/create/", {
                    "company_name": "Another", "job_title": "Engineer", "ctc": ctc,
                    "status": "PUBLISHED", "eligibility_criteria": {"placement_rule": policy},
                    "opens_at": (now - timedelta(days=1)).isoformat(),
                    "closes_at": (now + timedelta(days=1)).isoformat(),
                }, format="json")
                self.assertEqual(created.status_code, 201, created.data)
                url = f"/api/placement/jobs/{created.data['job_id']}/apply/"
                self.assertEqual(self.student.post(url, {}, format="json").status_code, expected)

    def test_bulk_placement_rolls_back_and_results_are_private(self):
        self.select_student()
        other = "2412345679"
        Students.objects.create(reg_no=other, email="b.2412345679@muj.manipal.edu",
                                is_active=True, created_at=timezone.now())
        response = self.staff.post(self.base + "placements/", {
            "placements": [{"reg_no": self.reg}, {"reg_no": other}]
        }, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertFalse(StudentPlacements.objects.exists())
        self.assertEqual(JobApplications.objects.get().status, "SELECTED")
        self.assertEqual(self.confirm().status_code, 201)
        second = self.actor("student", other)
        self.assertFalse(second.get("/api/placement/my-placements/").data["is_placed"])
        self.assertEqual(second.get(self.base + "placements/").status_code, 403)
        self.assertEqual(second.get(self.app).status_code, 404)

    def test_completion_and_decline_rules(self):
        self.select_student()
        self.manage("CLOSED")
        completed = self.staff.patch(self.base + "manage/", {"status": "COMPLETED"}, format="json")
        self.assertEqual(completed.status_code, 400)
        self.assertEqual(JobPostings.objects.get().status, "CLOSED")
        detail = self.student.get(self.app).data
        self.assertFalse(detail["can_withdraw"])
        self.assertTrue(detail["can_decline_offer"])
        rejected = self.student.patch(self.app, {"action": "WITHDRAW"}, format="json")
        self.assertEqual(rejected.status_code, 403)
        declined = self.student.patch(self.app, {"action": "DECLINE_OFFER"}, format="json")
        self.assertEqual(declined.data["status"], "OFFER_DECLINED")
        application = JobApplications.objects.get()
        self.assertIsNone(application.withdrawn_at)
        self.assertEqual(application.status_history[-1]["performed_by_role"], "student")
        self.assertEqual(self.confirm().status_code, 400)
        self.manage("COMPLETED")

    def test_completed_job_hides_non_actionable_updates(self):
        self.select_student()
        self.confirm()
        update = self.staff.post(self.base + "updates/", {
            "fields": [{"id": "city", "label": "City", "type": "text"}]
        }, format="json")
        self.assertEqual(update.status_code, 201)
        self.assertEqual(self.student.get("/api/dash/student/").data["pending_updates_count"], 1)
        self.manage("CLOSED")
        self.manage("COMPLETED")
        self.assertEqual(self.student.get("/api/dash/student/").data["pending_updates_count"], 0)
        self.assertEqual(self.student.get(self.app + "updates/").data["total_pending_updates"], 0)

    def test_compensation_and_advertised_vs_confirmed_ctc(self):
        self.select_student()
        for row in [{"ctc": None}, {"ctc": 0, "stipend": 0}, {"placement_details": {"unpaid": True}}]:
            self.assertEqual(self.confirm(**row).status_code, 400)
        self.assertEqual(JobApplications.objects.get().status, "SELECTED")
        self.assertEqual(self.confirm(ctc=910000).status_code, 201)
        for item in (self.student.get(self.app).data,
                     self.student.get("/api/placement/applications/").data["applications"][0],
                     self.student.get("/api/placement/my-placements/").data["placements"][0],
                     self.student.get("/api/dash/student/").data["placement_offers"][0]):
            self.assertEqual(item["advertised_ctc"], 800000)
            self.assertEqual(item["confirmed_ctc"], 910000)
            self.assertEqual(item["ctc"], 910000)

    def test_unpaid_internship_requires_explicit_confirmation(self):
        self.manage("PUBLISHED", job_details={"job_type": "Internship"})
        self.select_student()
        self.assertEqual(self.confirm(ctc=None).status_code, 400)
        self.assertEqual(self.confirm(ctc=None, placement_details={"unpaid": True}).status_code, 201)
        self.assertTrue(self.student.get("/api/placement/my-placements/").data["is_placed"])

    def report(self, **filters):
        response = self.staff.post("/api/tpo/reports/", {
            "filters": filters, "group_by": "batch"
        }, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_cohort_and_placement_status_filters(self):
        self.select_student()
        self.confirm(ctc=910000)
        for key, year, total in (("batch", 2024, 1), ("batch_year", 2024, 1),
                                 ("batch", 2028, 0), ("graduation_year", 2028, 1)):
            dashboard = self.staff.get("/api/dash/tpo/", {key: year}).data
            self.assertEqual(dashboard["students"]["total_placed"], total)
            self.assertEqual(self.report(**{key: year})["summary"]["placed_students"], total)
        self.assertEqual(self.report(batches=[2024])["summary"]["placed_students"], 1)
        for filters in ({"min_ctc": 1000000}, {"companies": ["Other"]}, {"job_ids": [999999]}):
            report = self.report(**filters)
            self.assertEqual(report["rows"], [])
            self.assertEqual(report["summary"]["unplaced_students"], 0)
            self.assertEqual(report["summary"]["students_with_matching_offers"], 0)
            self.assertEqual(report["grouped_statistics"][0]["placed_students"], 1)
            self.assertEqual(self.report(placement_status="UNPLACED", **filters)["rows"], [])

    def test_consistent_multiple_offer_statistics(self):
        self.select_student()
        self.confirm(ctc=900000)
        Students.objects.create(reg_no="2412345679", email="inactive@muj.manipal.edu",
                                is_active=False, created_at=timezone.now())
        now = timezone.now()
        created = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": "Another", "job_title": "Engineer", "ctc": 1200000,
            "status": "PUBLISHED", "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(),
        }, format="json")
        job = created.data["job_id"]
        self.base = f"/api/tpo/jobs/{job}/"
        self.student.post(f"/api/placement/jobs/{job}/apply/", {}, format="json")
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 201)
        dashboard = self.staff.get("/api/dash/tpo/").data
        summary = self.report()["summary"]
        self.assertEqual(summary["total_students"], 1)
        self.assertEqual(dashboard["students"]["total_registered"], 1)
        self.assertEqual(summary["average_ctc"], 1200000)
        self.assertEqual(dashboard["packages"]["average_ctc"], 1200000)
        self.assertEqual(summary["offer_packages"]["average_ctc"], 1050000)
        self.assertEqual(dashboard["offer_packages"], summary["offer_packages"])

    def test_verified_eligibility_and_staff_review(self):
        self.manage("PUBLISHED", eligibility_criteria={
            "min_cgpa": 7, "min_10th_percentage": 65, "require_resume": True,
            "require_verified_profile": True, "require_verified_documents": True,
        })
        now = timezone.now()
        StudentAcademics.objects.update(cgpa=8)
        q = StudentQualifications.objects.create(
            reg_no_id=self.reg, qualification_type="CLASS_10", percentage=80,
            verified=0, updated_at=now,
        )
        profile = f"/api/tpo/students/{self.reg}/profile/"
        review = {"cgpa_verified": True, "changes": {"qualifications": [
            {"qualification_id": q.pk, "verified": True}
        ]}}
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)
        self.assertEqual(self.student.patch(profile, review, format="json").status_code, 403)
        self.assertEqual(self.staff.patch(profile, review, format="json").status_code, 400)
        file = Files.objects.create(file_ref="sample", file_name="test.pdf", uploaded_at=now,
                                    uploaded_by_student_id=self.reg)
        QualificationDocuments.objects.create(qualification=q, file=file)
        result = self.staff.patch(profile, review, format="json")
        self.assertEqual(result.status_code, 200, result.data)
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)
        StudentResumes.objects.create(reg_no_id=self.reg, file=file)
        self.assertEqual(self.student.get(self.apply_url).status_code, 200)
        self.manage("PUBLISHED", eligibility_criteria={"min_cgpa": 7, "min_10th_percentage": 65})
        StudentAcademics.objects.update(profile_verified=0)
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)
        StudentAcademics.objects.update(profile_verified=1)
        StudentQualifications.objects.update(verified=0)
        self.assertEqual(self.student.get(self.apply_url).status_code, 403)

    def test_placed_elsewhere_blocks_each_progression_step(self):
        self.manage("PUBLISHED", eligibility_criteria={"placement_rule": {"type": "UNPLACED_ONLY"}})
        now = timezone.now()
        other = self.staff.post("/api/tpo/jobs/create/", {
            "company_name": "Other", "job_title": "Engineer", "ctc": 700000, "status": "PUBLISHED",
            "opens_at": (now - timedelta(days=1)).isoformat(),
            "closes_at": (now + timedelta(days=1)).isoformat(),
        }, format="json").data["job_id"]
        self.student.post(f"/api/placement/jobs/{other}/apply/", {}, format="json")
        base = self.base
        self.base = f"/api/tpo/jobs/{other}/"
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 201)
        self.base = base
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 400)
        self.manage("PUBLISHED", eligibility_criteria={})
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 200)
        self.manage("PUBLISHED", eligibility_criteria={"allow_placed_students": False})
        self.assertEqual(self.stage("SELECTED").status_code, 400)
        self.manage("PUBLISHED", eligibility_criteria={})
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.manage("PUBLISHED", eligibility_criteria={"allow_placed_students": False})
        self.assertEqual(self.confirm().status_code, 400)
        self.assertEqual(StudentPlacements.objects.count(), 1)

    def test_required_updates_gate_advancement_and_selection_locks_answers(self):
        def request_info(key):
            r = self.staff.post(self.base + "updates/", {"fields": [
                {"id": key, "label": key, "type": "text", "required": True}
            ]}, format="json")
            return r.data["update_id"]

        def answer(key, update_id):
            r = self.student.post(self.app + "updates/", {
                "update_id": update_id, "answers": {key: "Example"}
            }, format="json")
            self.assertEqual(r.status_code, 200, r.data)

        first = request_info("city")
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 400)
        answer("city", first)
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 200)
        second = request_info("area")
        self.assertEqual(self.stage("SELECTED").status_code, 400)
        answer("area", second)
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertFalse(self.student.get(self.app).data["can_edit"])
        edit = self.student.patch(self.app, {"action": "EDIT", "answers": {"skill": "Go"}}, format="json")
        self.assertEqual(edit.status_code, 403)
        third = request_info("joining")
        self.assertEqual(self.confirm().status_code, 400)
        answer("joining", third)
        self.assertEqual(self.confirm().status_code, 201)

    def test_unresolved_jobs_cannot_finish_and_completed_jobs_are_locked(self):
        def patch(**data):
            return self.staff.patch(self.base + "manage/", data, format="json")
        self.manage("CLOSED")
        self.assertEqual(patch(status="COMPLETED").status_code, 400)
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 200)
        self.assertEqual(patch(status="COMPLETED").status_code, 400)
        self.assertEqual(self.stage("SELECTED").status_code, 200)
        self.assertEqual(self.confirm().status_code, 201)
        self.assertEqual(patch(ctc=1500000).status_code, 400)
        self.manage("COMPLETED")
        self.assertEqual(patch(company_name="Different").status_code, 400)
        self.assertEqual(self.student.get("/api/placement/my-placements/").data["placements"][0]["company_name"], "Example")

    def test_filtered_summary_excludes_non_matching_students(self):
        self.select_student()
        self.confirm()
        report = self.report(placement_status="UNPLACED")
        self.assertEqual(report["overall_summary"]["placed_students"], 1)
        self.assertEqual(report["total_rows"], 0)
        self.assertEqual(report["filtered_summary"]["total_students"], 0)
        self.assertEqual(report["filtered_summary"]["placed_students"], 0)
        self.assertEqual(report["summary"], report["filtered_summary"])
        self.assertEqual(report["grouped_statistics"], [])
