from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from rest_framework_simplejwt.authentication import (
    JWTStatelessUserAuthentication
)

from drf_spectacular.utils import (
    extend_schema,
    OpenApiParameter
)

from drf_spectacular.types import OpenApiTypes

from database.models import Students, Tpo

from .services import (
    get_tpo_dashboard,
    get_student_dashboard
)


# ============================================
# TPO DASHBOARD
# ============================================

class TpoDashboard(APIView):

    authentication_classes = [
        JWTStatelessUserAuthentication
    ]

    permission_classes = [IsAuthenticated]

    @extend_schema(
        parameters=[
            OpenApiParameter(
                name="batch",
                type=OpenApiTypes.INT,
                required=False,
                description="Graduation year"
            ),

            OpenApiParameter(
                name="degree_id",
                type=OpenApiTypes.INT,
                required=False
            ),

            OpenApiParameter(
                name="program_id",
                type=OpenApiTypes.INT,
                required=False
            ),

            OpenApiParameter(
                name="from_date",
                type=OpenApiTypes.DATE,
                required=False
            ),

            OpenApiParameter(
                name="to_date",
                type=OpenApiTypes.DATE,
                required=False
            )
        ],

        responses={
            200: OpenApiTypes.OBJECT,
            400: OpenApiTypes.OBJECT,
            401: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT
        },

        tags=["Dashboard"]
    )
    def get(self, request):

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
            get_tpo_dashboard(
                request.query_params
            ),
            status=status.HTTP_200_OK
        )


# ============================================
# STUDENT DASHBOARD
# ============================================

class StudentDashboard(APIView):

    authentication_classes = [
        JWTStatelessUserAuthentication
    ]

    permission_classes = [IsAuthenticated]

    @extend_schema(
        responses={
            200: OpenApiTypes.OBJECT,
            401: OpenApiTypes.OBJECT,
            403: OpenApiTypes.OBJECT
        },

        tags=["Dashboard"]
    )
    def get(self, request):

        if request.auth.get("role") != "student":

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        student = Students.objects.filter(
            reg_no=request.auth.get("user_id"),
            is_active=True
        ).first()

        if not student:

            return Response(
                {"message": "Access denied"},
                status=status.HTTP_403_FORBIDDEN
            )

        return Response(
            get_student_dashboard(student.reg_no),
            status=status.HTTP_200_OK
        )