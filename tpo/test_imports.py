from io import BytesIO
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone
from openpyxl import Workbook, load_workbook
from rest_framework.test import APIClient

from database.models import JobApplications, Notifications, StudentPlacements, Students, Tpo
from placements.test_lifecycle import PlacementFixture
from .workbooks import COLUMNS, MIME


def workbook(*rows):
    book = Workbook()
    for row in rows:
        book.active.append(row)
    stream = BytesIO()
    book.save(stream)
    return stream.getvalue()


class ImportTests(PlacementFixture):
    other = "2512345678"

    def applicant(self, reg):
        Students.objects.create(reg_no=reg, name="Student", email=f"b.{reg}@muj.manipal.edu",
                                is_active=True, created_at=timezone.now())
        student = self.actor("student", reg)
        self.assertEqual(student.post(self.apply_url, {}, format="json").status_code, 201)

    def upload(self, data, kind="applicants", client=None, **options):
        file = SimpleUploadedFile("results.xlsx", data, content_type=MIME)
        return (client or self.staff).post(self.base + kind + "/import/",
                                           {"file": file, **options}, format="multipart")

    def preview(self, data, kind="applicants", **options):
        response = self.upload(data, kind, **options)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["mode"], "preview")
        return response.data

    def commit(self, data, kind="applicants", **options):
        preview = self.preview(data, kind, **options)
        response = self.upload(data, kind, mode="confirm", preview_token=preview["preview_token"], **options)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["counts"], preview["counts"])
        return response.data

    def test_template_download_and_access(self):
        for kind, columns in COLUMNS.items():
            url = self.base + kind + "/import/"
            self.assertEqual(APIClient().get(url).status_code, 401)
            self.assertEqual(self.student.get(url).status_code, 403)
            self.assertEqual(self.student.post(url, {}).status_code, 403)
            response = self.staff.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], MIME)
            sheet = load_workbook(BytesIO(response.content)).active
            self.assertEqual(next(sheet.values), columns)
            self.assertEqual(self.upload(response.content, kind).status_code, 400)

    def test_mixed_status_selection_and_placement(self):
        self.applicant(self.other)
        self.commit(workbook(["reg_no", "status", "round_id"],
                             [int(self.reg), "shortlisted", 1], [self.other, "SHORTLISTED", 1]))
        data = workbook(["reg_no", "status"], [self.reg, "SELECTED"], [self.other, "REJECTED"])
        before = Notifications.objects.count()
        preview = self.preview(data)
        self.assertEqual(preview["counts"], {"SELECTED": 1, "REJECTED": 1})
        self.assertEqual(JobApplications.objects.filter(status="SHORTLISTED").count(), 2)
        self.assertEqual(Notifications.objects.count(), before)
        confirm = {"mode": "confirm", "preview_token": preview["preview_token"]}
        self.assertEqual(self.upload(data, **confirm).status_code, 200)
        self.assertEqual(Notifications.objects.count(), before + 2)
        self.assertEqual(self.upload(data, **confirm).status_code, 400)
        self.assertEqual(JobApplications.objects.get(reg_no_id=self.other).status, "REJECTED")
        self.assertEqual(JobApplications.objects.get(reg_no_id=self.reg).status_history[-1]["status"], "SELECTED")
        self.assertFalse(StudentPlacements.objects.exists())
        offers = workbook(COLUMNS["placements"], [int(self.reg), 975000.50, 12000, "Jaipur", '{"team":"ERP"}'])
        self.assertEqual(self.preview(offers, "placements")["counts"], {"PLACED": 1})
        self.assertFalse(StudentPlacements.objects.exists())
        self.commit(offers, "placements")
        result = self.student.get("/api/placement/my-placements/").data["placements"][0]
        self.assertEqual(result["ctc"], 975000.50)
        self.assertEqual(result["placement_details"], {"team": "ERP", "location": "Jaipur"})
        self.assertEqual(self.student.get(self.app).data["status"], "PLACED")
        self.assertEqual(self.upload(offers, "placements").status_code, 400)
        self.assertEqual(StudentPlacements.objects.count(), 1)

    def test_reg_no_only_defaults_and_round_rules(self):
        data = workbook(["reg_no"], [self.reg])
        self.assertEqual(self.upload(data).status_code, 400)
        self.assertEqual(self.upload(data, "placements").status_code, 400)
        self.assertEqual(self.stage("SHORTLISTED", round_id=1).status_code, 200)
        self.commit(data)
        self.assertEqual(JobApplications.objects.get().status, "SELECTED")
        self.commit(data, "placements")
        self.assertEqual(StudentPlacements.objects.get().ctc, 800000)

    def test_reject_remaining_requires_unchanged_preview(self):
        self.applicant(self.other)
        data = workbook(COLUMNS["applicants"], [self.reg, "SHORTLISTED", 1])
        options = {"reject_remaining": "true"}
        preview = self.preview(data, **options)
        self.assertEqual(preview["rejected_remaining"], [self.other])
        self.applicant("2611111111")
        response = self.upload(data, mode="confirm", preview_token=preview["preview_token"], **options)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(JobApplications.objects.filter(status="APPLIED").count(), 3)
        result = self.commit(data, **options)
        self.assertEqual(result["counts"], {"SHORTLISTED": 1, "REJECTED": 2})
        self.assertEqual(JobApplications.objects.filter(status="REJECTED").count(), 2)

    def test_changed_or_expired_preview_fails(self):
        data = workbook(COLUMNS["applicants"], [self.reg, "SHORTLISTED", 1])
        token = self.preview(data)["preview_token"]
        confirm = {"mode": "confirm", "preview_token": token}
        changed = workbook(["reg_no", "status"], [self.reg, "REJECTED"])
        self.assertEqual(self.upload(changed, **confirm).status_code, 400)
        self.assertEqual(self.upload(data, reject_remaining="true", **confirm).status_code, 400)
        self.assertEqual(self.upload(data, mode="confirm").status_code, 400)
        second = Tpo.objects.create(name="Other", email="other@jaipur.manipal.edu", role="TPO")
        self.assertEqual(self.upload(data, client=self.actor("tpo", second.pk), **confirm).status_code, 400)
        with patch("tpo.imports.PREVIEW_SECONDS", -1):
            self.assertEqual(self.upload(data, **confirm).status_code, 400)
        self.assertEqual(JobApplications.objects.get().status, "APPLIED")

    def test_invalid_spreadsheets_and_row_errors(self):
        for data in (b"broken zip", workbook(["reg_no", "reg_no"], [self.reg, self.reg]),
                     workbook(["reg_no"], [self.reg], [int(self.reg)]),
                     workbook(["reg_no"], ["=1234567890"]), workbook(["reg_no"], ["123"])):
            self.assertEqual(self.upload(data).status_code, 400)
        invalid = workbook(COLUMNS["applicants"], [self.reg, "SHORTLISTED", 99],
                           [self.other, "SELECTED"])
        response = self.upload(invalid)
        self.assertEqual(response.status_code, 400)
        self.assertEqual([int(e["row"]) for e in response.data["errors"]], [2, 3])
        self.assertEqual(JobApplications.objects.get().status, "APPLIED")
        self.select_student()
        for value in (-5, 15.125, "abc"):
            response = self.upload(workbook(["reg_no", "ctc"], [self.reg, value]), "placements")
            self.assertEqual(response.status_code, 400)
        self.assertFalse(StudentPlacements.objects.exists())

    def test_rollback_when_second_group_fails(self):
        self.applicant(self.other)
        data = workbook(COLUMNS["applicants"], [self.reg, "SHORTLISTED", 1], [self.other, "REJECTED"])
        token = self.preview(data)["preview_token"]
        before = Notifications.objects.count()
        from .services import update_job_applicants
        from rest_framework.exceptions import ValidationError

        def fail_second(job_id, payload, tpo_id):
            if payload["status"] == "REJECTED":
                raise ValidationError("Failed second group")
            return update_job_applicants(job_id, payload, tpo_id)

        with patch("tpo.imports.services.update_job_applicants", side_effect=fail_second):
            self.assertEqual(self.upload(data, mode="confirm", preview_token=token).status_code, 400)
        self.assertEqual(JobApplications.objects.filter(status="APPLIED").count(), 2)
        self.assertEqual(Notifications.objects.count(), before)

    def test_bulk_placement_is_atomic_and_rechecks_updates(self):
        self.applicant(self.other)
        self.commit(workbook(COLUMNS["applicants"], [self.reg, "SHORTLISTED", 1],
                             [self.other, "SHORTLISTED", 1]))
        self.commit(workbook(["reg_no"], [self.reg], [self.other]))
        invalid = workbook(["reg_no", "ctc"], [self.reg, 900000], [self.other, -10])
        self.assertEqual(self.upload(invalid, "placements").status_code, 400)
        offers = workbook(["reg_no", "ctc"], [self.reg, 900000], [self.other, 750000])
        preview = self.preview(offers, "placements")
        update = self.staff.post(self.base + "updates/", {
            "fields": [{"id": "city", "type": "text", "label": "City", "required": True}]
        }, format="json")
        self.assertEqual(update.status_code, 201)
        result = self.upload(offers, "placements", mode="confirm", preview_token=preview["preview_token"])
        self.assertEqual(result.status_code, 400)
        self.assertEqual(len(result.data["errors"]), 2)
        self.assertFalse(StudentPlacements.objects.exists())
        self.assertEqual(JobApplications.objects.filter(status="SELECTED").count(), 2)
        for reg in (self.reg, self.other):
            client = self.actor("student", reg)
            response = client.post(self.app + "updates/", {
                "update_id": update.data["update_id"], "answers": {"city": "Jaipur"}
            }, format="json")
            self.assertEqual(response.status_code, 200)
        self.commit(offers, "placements")
        self.assertEqual(StudentPlacements.objects.count(), 2)
        self.assertEqual(JobApplications.objects.filter(status="PLACED").count(), 2)

    def test_ambiguous_files_fail(self):
        self.applicant(self.other)
        mixed = workbook(["reg_no", "status"], [self.reg, "REJECTED"], [self.other])
        self.assertEqual(self.upload(mixed).status_code, 400)
        book = load_workbook(BytesIO(workbook(["reg_no", "status"], [self.reg, "REJECTED"])))
        book.active.row_dimensions[2].hidden = True
        output = BytesIO()
        book.save(output)
        self.assertEqual(self.upload(output.getvalue()).status_code, 400)
        self.assertEqual(self.upload(workbook(["reg_no", "status"], [self.reg, "REJECTED"]),
                                     reject_remaining="true").status_code, 400)

    def test_large_selection_and_row_limit(self):
        self.manage("PUBLISHED", recruitment_timeline=[])
        regs = [str(2500000000 + i) for i in range(2000)]
        now = timezone.now()
        Students.objects.bulk_create([
            Students(reg_no=reg, email=f"b.{reg}@muj.manipal.edu", is_active=True, created_at=now)
            for reg in regs
        ])
        JobApplications.objects.bulk_create([
            JobApplications(job_id=self.job, reg_no_id=reg, status="APPLIED", applied_at=now,
                            updated_at=now, answers={}, status_history=[], completed_updates=[],
                            edit_allowed=False) for reg in regs
        ])
        rows = [[reg] for reg in regs]
        oversized = workbook(["reg_no"], *rows, [self.reg])
        self.assertEqual(self.upload(oversized).status_code, 400)
        data = workbook(["reg_no"], *rows)
        result = self.commit(data)
        self.assertEqual(result["counts"], {"SELECTED": 2000})
        self.assertEqual(JobApplications.objects.filter(status="SELECTED").count(), 2000)
        self.assertEqual(JobApplications.objects.get(reg_no_id=self.reg).status, "APPLIED")
