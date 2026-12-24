from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser
from rest_framework.exceptions import PermissionDenied, ValidationError
from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication
from database.models import Tpo, RegistrationBatch
from biodata.services import validate_payload, validate_boolean, validate_integer
from .semesters import configure_semester, list_settings, set_semester_limit
from .imports import import_workbook
from .workbooks import template
from .options import (placement_options, job_options, student_options, staff_program_options,
                      semester_options, form_options, report_options)
from .services import (
    create_job_posting, get_job_applicants, manage_job, delete_job,
    update_job_applicants, get_job_details, create_job_update,
    confirm_placements, get_placement_results, get_all_jobs, is_edit_allowed,
    create_announcement, generate_report,
)
from utils.profile_corrections import (
    list_profile_requests,
    get_student_profile,
    manage_student_profile,
)


class TPOAdminView(APIView):
    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.auth.get('role') != 'tpo':
            raise PermissionDenied('Access denied')
        self.tpo = Tpo.objects.filter(tpo_id=request.auth.get('user_id'), role__iexact='TPO').first()
        if self.tpo is None:
            raise PermissionDenied('Access denied')

    def handle_exception(self, exc):
        if isinstance(exc, ValueError):
            exc = ValidationError({'message': str(exc)})
        return super().handle_exception(exc)


class ProgramOptions(TPOAdminView):
    def get(self, request):
        return Response(staff_program_options(request.query_params))


class SemesterOptions(TPOAdminView):
    def get(self, request):
        return Response(semester_options(request.query_params))


class FormOptions(TPOAdminView):
    def get(self, request):
        return Response(form_options(request.query_params))


class ReportOptions(TPOAdminView):
    def get(self, request):
        return Response(report_options())


class PlacementOptions(TPOAdminView):
    def get(self, request):
        return Response(placement_options())


class JobOptions(TPOAdminView):
    def get(self, request, job_id):
        return Response(job_options(job_id), headers={"Cache-Control": "private, no-store"})


class StudentOptions(TPOAdminView):
    def get(self, request):
        return Response(student_options(request.query_params), headers={"Cache-Control": "private, no-store"})


class RegistrationBatches(TPOAdminView):
    def get(self, request):
        rows = RegistrationBatch.objects.order_by("batch_year").values("batch_year", "enabled")
        return Response(list(rows))

    def post(self, request):
        validate_payload(request.data)
        if set(request.data) != {"batch_year", "enabled"}:
            raise ValidationError("Provide batch_year and enabled")
        year = validate_integer(request.data["batch_year"], "batch_year", 2023, 2099)
        enabled = validate_boolean(request.data["enabled"], "enabled")
        RegistrationBatch.objects.update_or_create(batch_year=year, defaults={"enabled": enabled})
        return Response({"batch_year": year, "enabled": enabled})


class SemesterSettings(TPOAdminView):
    def patch(self, request):
        return Response(set_semester_limit(request.data))

    def get(self, request):
        return Response(list_settings(request.query_params))

    def post(self, request):
        return Response(configure_semester(request.data))


class CreateJobPosting(TPOAdminView):
    def post(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError('Invalid request body')
        job = create_job_posting(request.data, self.tpo)
        return Response({'message': 'Job posting created successfully', 'job_id': job.job_id, 'status': job.status, 'edit_allowed': job.edit_allowed, 'edit_closes_at': job.edit_closes_at, 'edit_window_open': is_edit_allowed(job)}, status=201)


class JobSpreadsheetImport(TPOAdminView):
    parser_classes = [MultiPartParser]
    kind = None

    def get(self, request, job_id):
        get_job_details(job_id)
        return template(self.kind)

    def post(self, request, job_id):
        return Response(import_workbook(request, job_id, self.kind, self.tpo.tpo_id))


class JobApplicants(TPOAdminView):
    def get(self, request, job_id):
        return Response(get_job_applicants(job_id, reg_no=request.query_params.get('reg_no'), round_id=request.query_params.get('round_id'), status=request.query_params.get('status')))

    def patch(self, request, job_id):
        return Response(update_job_applicants(job_id, request.data, self.tpo.tpo_id))


class ManageJob(TPOAdminView):
    def get(self, request, job_id):
        return Response(get_job_details(job_id))

    def patch(self, request, job_id):
        job = manage_job(job_id, request.data)
        return Response({'message': 'Job updated successfully', 'job_id': job.job_id, 'status': job.status, 'updated_at': job.updated_at, 'edit_allowed': job.edit_allowed, 'edit_closes_at': job.edit_closes_at, 'edit_window_open': is_edit_allowed(job)})

    def delete(self, request, job_id):
        delete_job(job_id)
        return Response({'message': 'Draft job deleted successfully'})


class JobUpdates(TPOAdminView):
    def post(self, request, job_id):
        return Response(create_job_update(job_id, request.data), status=201)


class PlacementResults(TPOAdminView):
    def get(self, request, job_id):
        return Response(get_placement_results(job_id))

    def post(self, request, job_id):
        return Response(confirm_placements(job_id, request.data, self.tpo.tpo_id), status=201)


class ListJobPostings(TPOAdminView):
    def get(self, request):
        return Response(get_all_jobs())


class Announcements(TPOAdminView):
    """Manual TPO announcements; no reading or mark-as-read methods."""

    def post(self, request):
        return Response(create_announcement(request.data), status=201)


class GenerateReport(TPOAdminView):

    def post(self, request):
        return Response(generate_report(request.data))


class ProfileCorrectionRequests(TPOAdminView):

    authentication_classes = [JWTStatelessUserAuthentication]

    def get(self, request):
        return Response(
            list_profile_requests(
                reg_no=request.query_params.get("reg_no"),
                status=request.query_params.get("status"),
                request_id=request.query_params.get("request_id"),
                limit=request.query_params.get("limit", 50),
                offset=request.query_params.get("offset", 0)
            )
        )


class QualificationEvidence(TPOAdminView):
    def get(self, request, reg_no, qualification_id, file_id):
        from utils.filemanager import view_qualification_evidence

        return Response(
            view_qualification_evidence(reg_no, qualification_id, file_id),
            headers={"Cache-Control": "private, no-store"},
        )


class ManageStudentProfile(TPOAdminView):

    authentication_classes = [JWTStatelessUserAuthentication]

    def get(self, request, reg_no):
        return Response(
            get_student_profile(reg_no)
        )

    def patch(self, request, reg_no):
        return Response(
            manage_student_profile(
                reg_no,
                request.data,
                self.tpo.tpo_id
            )
        )
