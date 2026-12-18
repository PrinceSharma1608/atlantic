"""Atlantix accounts API views."""

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import AuthenticationFailed, NotAuthenticated, ValidationError

from drf_spectacular.utils import extend_schema
from drf_spectacular.types import OpenApiTypes

from .Auth import AtlantixJWTAuthentication, revoke_token
from .service import (
    signup_student,
    login,
    validate_payload,
    reset_pw,
    validate_otp,
    reset_password,
    change_initial_password,
    change_authenticated_password,
)


TAG = ["Accounts"]


class PublicAccountView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]


class Signup(PublicAccountView):

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        return Response(signup_student(request.data), status=status.HTTP_200_OK)


class Login(PublicAccountView):

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        try:
            return Response(login(request.data))
        except AuthenticationFailed as exc:
            return Response(
                {"message": str(exc.detail)},
                status=status.HTTP_401_UNAUTHORIZED
            )


class resetPassword(PublicAccountView):

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        validate_payload(request.data)
        reset_pw(request.data.get("email"))

        return Response({
            "message": "If the account exists, an OTP will be sent."
        })


class validateOTP(PublicAccountView):

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        validate_payload(request.data)

        if validate_otp(request.data.get("email"), request.data.get("otp")):
            return Response({"message": "OTP validated successfully"})

        # The service returned normally so invalid-attempt counters commit.
        return Response(
            {"message": "Invalid or expired OTP"},
            status=status.HTTP_400_BAD_REQUEST
        )


class changePassword(PublicAccountView):
    """Existing forgot-password endpoint (email + OTP + new password)."""

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        if reset_password(request.data):
            return Response({"message": "Password changed successfully"})

        return Response(
            {"message": "Invalid or expired OTP"},
            status=status.HTTP_400_BAD_REQUEST
        )


class ChangePassword(APIView):
    """First-login challenge or authenticated voluntary password change."""

    authentication_classes = [AtlantixJWTAuthentication]
    permission_classes = [AllowAny]

    @extend_schema(request=OpenApiTypes.OBJECT, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        validate_payload(request.data)

        if "password_change_token" in request.data:
            if request.auth is not None:
                raise ValidationError(
                    "Send either the password-change token or an access token, not both"
                )
            return Response(change_initial_password(request.data))

        if request.auth is None:
            raise NotAuthenticated("Access token or password-change token is required")

        return Response(change_authenticated_password(request.auth, request.data))


class Logout(APIView):
    authentication_classes = [AtlantixJWTAuthentication]
    permission_classes = [IsAuthenticated]

    @extend_schema(request=None, responses=OpenApiTypes.OBJECT, tags=TAG)
    def post(self, request):
        revoke_token(request.auth)
        return Response({"message": "Logged out successfully"})
