from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated

from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication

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