from django.db import models
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import ( JWTStatelessUserAuthentication)

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from database.models import Tpo
from .services import create_job_posting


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