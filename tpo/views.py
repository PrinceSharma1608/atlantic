from django.db import models
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import ( JWTStatelessUserAuthentication)

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes
from .services import get_job_applicants, create_job_posting , manage_job, delete_job
from database.models import Tpo
from .services import update_job_applicants



class CreateJobPosting(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={201: OpenApiTypes.OBJECT},
        tags=["TPO - Job Management"]
    )
    def post(self, request):

        if request.auth.get("role") != "tpo":
            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        tpo = Tpo.objects.filter(
            tpo_id=request.auth.get("user_id"),
            role__iexact="TPO Admin"
        ).first()

        if not tpo:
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
            job = create_job_posting(request.data, tpo)

            return Response(
                {
                    "message": "Job posting created successfully",
                    "job_id": job.job_id,
                    "status": job.status
                },
                status=status.HTTP_201_CREATED
            )

        except ValueError as e:
            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


           


class JobApplicants(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["TPO - Job Management"]
    )
    def get(self, request, job_id):

        if request.auth.get("role") != "tpo":
            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        tpo = Tpo.objects.filter(
            tpo_id=request.auth.get("user_id"),
            role__iexact="TPO Admin"
        ).first()

        if not tpo:
            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        return Response(
            get_job_applicants(
                job_id=job_id,
                reg_no=request.query_params.get("reg_no"),
                round_id=request.query_params.get("round_id"),
                status=request.query_params.get("status")
            ),
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            200: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["TPO - Job Management"]
    )
    def patch(self, request, job_id):

        if request.auth.get("role") != "tpo":

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        tpo = Tpo.objects.filter(
            tpo_id=request.auth.get("user_id"),
            role__iexact="TPO Admin"
        ).first()

        if not tpo:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        result = update_job_applicants(
            job_id=job_id,
            data=request.data,
            tpo_id=tpo.tpo_id
        )

        return Response(
            result,
            status=status.HTTP_200_OK
        )


      


class ManageJob(APIView):

    authentication_classes = [JWTStatelessUserAuthentication]
    permission_classes = [IsAuthenticated]

    def is_tpo(self, request):

        if request.auth.get("role") != "tpo":
            return False

        return Tpo.objects.filter(
            tpo_id=request.auth.get("user_id"),
            role__iexact="TPO Admin"
        ).exists()

    @extend_schema(
        request=OpenApiTypes.OBJECT,
        responses={
            200: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["TPO - Job Management"]
    )
    def patch(self, request, job_id):

        if not self.is_tpo(request):

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        try:

            job = manage_job(job_id, request.data)

            return Response(
                {
                    "message": "Job updated successfully",
                    "job_id": job.job_id,
                    "status": job.status,
                    "updated_at": job.updated_at
                },
                status=status.HTTP_200_OK
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT,
            404: OpenApiTypes.OBJECT
        },
        tags=["TPO - Job Management"]
    )
    def delete(self, request, job_id):

        if not self.is_tpo(request):

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        try:

            delete_job(job_id)

            return Response(
                {"message": "Draft job deleted successfully"},
                status=status.HTTP_200_OK
            )

        except ValueError as e:

            return Response(
                {"message": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


        from drf_spectacular.utils import (
    extend_schema,
    OpenApiParameter
)

from drf_spectacular.types import OpenApiTypes

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from rest_framework_simplejwt.authentication import (
    JWTStatelessUserAuthentication
)

from database.models import Tpo

from .services import get_tpo_dashboard
