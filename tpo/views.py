from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from database.models import Tpo
from .services import (
    create_job_posting, get_job_applicants, manage_job, delete_job,
    update_job_applicants, get_job_details, create_job_update,
    confirm_placements, get_placement_results, get_all_jobs, is_edit_allowed,
    create_announcement,
)

TAG = ['TPO - Job Management']


class TPOAdminView(APIView):
    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.auth.get('role') != 'tpo':
            raise PermissionDenied('Access denied')
        self.tpo = Tpo.objects.filter(tpo_id=request.auth.get('user_id'), role__iexact='TPO Admin').first()
        if self.tpo is None:
            raise PermissionDenied('Access denied')

    def handle_exception(self, exc):
        if isinstance(exc, ValueError):
            exc = ValidationError({'message': str(exc)})
        return super().handle_exception(exc)


class CreateJobPosting(TPOAdminView):
    @extend_schema(request=OpenApiTypes.OBJECT, responses={201: OpenApiTypes.OBJECT}, tags=TAG)
    def post(self, request):
        if not isinstance(request.data, dict):
            raise ValidationError('Invalid request body')
        job = create_job_posting(request.data, self.tpo)
        return Response({'message': 'Job posting created successfully', 'job_id': job.job_id, 'status': job.status, 'edit_allowed': job.edit_allowed, 'edit_closes_at': job.edit_closes_at, 'edit_window_open': is_edit_allowed(job)}, status=201)


class JobApplicants(TPOAdminView):
    @extend_schema(parameters=[OpenApiParameter('reg_no', str), OpenApiParameter('round_id', int), OpenApiParameter('status', str)], responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request, job_id):
        return Response(get_job_applicants(job_id, reg_no=request.query_params.get('reg_no'), round_id=request.query_params.get('round_id'), status=request.query_params.get('status')))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def patch(self, request, job_id):
        return Response(update_job_applicants(job_id, request.data, self.tpo.tpo_id))


class ManageJob(TPOAdminView):
    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request, job_id):
        return Response(get_job_details(job_id))

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def patch(self, request, job_id):
        job = manage_job(job_id, request.data)
        return Response({'message': 'Job updated successfully', 'job_id': job.job_id, 'status': job.status, 'updated_at': job.updated_at, 'edit_allowed': job.edit_allowed, 'edit_closes_at': job.edit_closes_at, 'edit_window_open': is_edit_allowed(job)})

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def delete(self, request, job_id):
        delete_job(job_id)
        return Response({'message': 'Draft job deleted successfully'})


class JobUpdates(TPOAdminView):
    @extend_schema(request=OpenApiTypes.OBJECT, responses={201: OpenApiTypes.OBJECT}, tags=TAG)
    def post(self, request, job_id):
        return Response(create_job_update(job_id, request.data), status=201)


class PlacementResults(TPOAdminView):
    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request, job_id):
        return Response(get_placement_results(job_id))

    @extend_schema(request=OpenApiTypes.OBJECT, responses={201: OpenApiTypes.OBJECT}, tags=TAG)
    def post(self, request, job_id):
        return Response(confirm_placements(job_id, request.data, self.tpo.tpo_id), status=201)


class ListJobPostings(TPOAdminView):
    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request):
        return Response(get_all_jobs())

    
class Announcements(TPOAdminView):
    """Manual TPO announcements; no reading or mark-as-read methods."""

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            201: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            401: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
        },
        tags=["TPO - Notifications"],
    )
    def post(self, request):
        return Response(create_announcement(request.data), status=201)


from .services import generate_report


class GenerateReport(TPOAdminView):

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses=OpenApiTypes.OBJECT,
        tags=["TPO - Reports"]
    )
    def post(self, request):

        return Response(generate_report(request.data))


    from accounts.Auth import AtlantixJWTAuthentication

from utils.profile_corrections import (
    list_profile_requests,
    get_student_profile,
    manage_student_profile,
)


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