"""Student-side placement API views."""

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from database.models import JobPostings, Students

from .services import (
    VISIBLE_JOB_STATUSES,
    get_all_jobs,
    load_application_form,
    submit_application,
    get_my_applications,
    get_application_details,
    manage_application,
    get_application_updates,
    submit_application_update,
    get_my_placements,
)

TAG = ["Placement"]


class StudentPlacementView(APIView):
    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def get_student(self, request):
        if not request.auth or request.auth.get("role") != "student":
            return None

        reg_no = request.auth.get("user_id")
        if not reg_no:
            return None

        return Students.objects.filter(
            reg_no=reg_no, is_active=True
        ).first()

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.student = self.get_student(request)

        if self.student is None:
            raise PermissionDenied("Access denied")

    def handle_exception(self, exc):
        if isinstance(exc, ValueError):
            exc = ValidationError({"message": str(exc)})
        return super().handle_exception(exc)


class ListJobs(StudentPlacementView):

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request):
        jobs = get_all_jobs()
        return Response({"total_jobs": len(jobs), "jobs": jobs})


class ApplyJob(StudentPlacementView):

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT,
        },
        tags=TAG,
    )
    def get(self, request, job_id):
        job = JobPostings.objects.filter(
            job_id=job_id, status__in=VISIBLE_JOB_STATUSES
        ).first()

        if job is None:
            raise NotFound("Job not found")

        return Response(load_application_form(self.student.reg_no, job))

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            201: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT,
        },
        tags=TAG,
    )
    def post(self, request, job_id):
        if not isinstance(request.data, dict):
            raise ValidationError("Invalid request body")

        application = submit_application(
            reg_no=self.student.reg_no,
            job_id=job_id,
            submitted_answers=request.data.get("answers", {}),
        )

        return Response({
            "message": "Application submitted successfully",
            "application_id": application.application_id,
            "job_id": application.job_id,
            "status": application.status,
            "applied_at": application.applied_at,
        }, status=status.HTTP_201_CREATED)


class MyApplications(StudentPlacementView):

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request):
        return Response(get_my_applications(self.student.reg_no))


class ManageApplication(StudentPlacementView):

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request, job_id):
        return Response(get_application_details(self.student.reg_no, job_id))

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses=OpenApiTypes.OBJECT,
        tags=TAG,
    )
    def patch(self, request, job_id):
        return Response(manage_application(
            self.student.reg_no, job_id, request.data
        ))


class ApplicationUpdates(StudentPlacementView):

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request, job_id):
        return Response(get_application_updates(self.student.reg_no, job_id))

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses=OpenApiTypes.OBJECT,
        tags=TAG,
    )
    def post(self, request, job_id):
        return Response(submit_application_update(
            self.student.reg_no, job_id, request.data
        ))


class MyPlacements(StudentPlacementView):

    @extend_schema(responses=OpenApiTypes.OBJECT, tags=TAG)
    def get(self, request):
        return Response(get_my_placements(self.student.reg_no))
