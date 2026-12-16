from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import (
    JWTStatelessUserAuthentication
)
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from rest_framework_simplejwt.authentication import (
    JWTStatelessUserAuthentication
)

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from database.models import JobPostings, Students

from .services import (
    load_application_form,
    submit_application
)


class ApplyJob(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def get_student(self, request):

        if request.auth.get("role") != "student":
            return None

        return Students.objects.filter(
            reg_no=request.auth.get("user_id"),
            is_active=True
        ).first()


    # ========================================
    # GET: LOAD APPLICATION FORM
    # ========================================

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["Placement"]
    )
    def get(self, request, job_id):

        student = self.get_student(request)

        if not student:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        job = JobPostings.objects.filter(
            job_id=job_id,
            status__in=["PUBLISHED", "CLOSED", "COMPLETED"]
        ).first()

        if not job:

            return Response(
                {"message": "Job not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        try:

            result = load_application_form(
                student.reg_no,
                job
            )

            return Response(
                result,
                status=status.HTTP_200_OK
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


    # ========================================
    # POST: SUBMIT APPLICATION
    # ========================================

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            201: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["Placement"]
    )
    def post(self, request, job_id):

        student = self.get_student(request)

        if not student:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        if not isinstance(request.data, dict):

            return Response(
                {"message": "Invalid request body"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            application = submit_application(
                reg_no=student.reg_no,
                job_id=job_id,
                submitted_answers=request.data.get("answers", {})
            )

            return Response(
                {
                    "message": "Application submitted successfully",
                    "application_id": application.application_id,
                    "job_id": application.job_id,
                    "status": application.status,
                    "applied_at": application.applied_at
                },
                status=status.HTTP_201_CREATED
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )
from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from .services import get_all_jobs


class ListJobs(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    @extend_schema(
        responses={200: OpenApiTypes.OBJECT},
        tags=["Placement"]
    )
    def get(self, request):

        if request.auth.get("role") != "student":
            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        jobs = get_all_jobs()

        return Response(
            {
                "total_jobs": len(jobs),
                "jobs": jobs
            },
            status=status.HTTP_200_OK
        )


class ApplyJob(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def get_student(self, request):

        if request.auth.get("role") != "student":
            return None

        return Students.objects.filter(
            reg_no=request.auth.get("user_id"),
            is_active=True
        ).first()


    # ========================================
    # GET: LOAD APPLICATION FORM
    # ========================================

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["Placement"]
    )
    def get(self, request, job_id):

        student = self.get_student(request)

        if not student:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        job = JobPostings.objects.filter(
            job_id=job_id,
            status__in=["PUBLISHED", "CLOSED", "COMPLETED"]
        ).first()

        if not job:

            return Response(
                {"message": "Job not found"},
                status=status.HTTP_404_NOT_FOUND
            )

        try:

            result = load_application_form(
                student.reg_no,
                job
            )

            return Response(
                result,
                status=status.HTTP_200_OK
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


    # ========================================
    # POST: SUBMIT APPLICATION
    # ========================================

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            201: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["Placement"]
    )
    def post(self, request, job_id):

        student = self.get_student(request)

        if not student:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        if not isinstance(request.data, dict):

            return Response(
                {"message": "Invalid request body"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            application = submit_application(
                reg_no=student.reg_no,
                job_id=job_id,
                submitted_answers=request.data.get("answers", {})
            )

            return Response(
                {
                    "message": "Application submitted successfully",
                    "application_id": application.application_id,
                    "job_id": application.job_id,
                    "status": application.status,
                    "applied_at": application.applied_at
                },
                status=status.HTTP_201_CREATED
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )