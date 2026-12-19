"""Atlantix access token issuance and revocation.

All protected API views must use AtlantixJWTAuthentication (not the
unmodified JWTStatelessUserAuthentication). See the accompanying SQL.
"""

from datetime import datetime, timedelta, timezone as dt_timezone

from django.db import connection
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac

from rest_framework_simplejwt.authentication import JWTStatelessUserAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import AccessToken

from database.models import Students, Tpo


ACCESS_TOKEN_LIFETIME = timedelta(hours=1)
STAFF_ROLES = {"TPO": "TPO", "HOD": "HoD", "Admin": "Admin"}


def check_onboarding(account, role):
    if role == "student" and account.last_login is None:
        raise InvalidToken("Password change required")
    if role == "tpo" and (
        account.password_change_required or account.role not in STAFF_ROLES.values()
    ):
        raise InvalidToken("Staff onboarding required")


def password_stamp(stored_password):
    # HMAC the stored password hash, never expose the hash in the JWT.
    return salted_hmac(
        "atlantix.access-token.password",
        stored_password,
        algorithm="sha256"
    ).hexdigest()


def account_for_role(user_id, role, lock=False):
    """Return the current active account using the same role/ID as the JWT."""
    if role == "student":
        if (
            not isinstance(user_id, str)
            or len(user_id) != 10
            or not user_id.isascii()
            or not user_id.isdigit()
        ):
            return None
        queryset = Students.objects.filter(reg_no=user_id, is_active=True)
    elif role == "tpo":
        if isinstance(user_id, bool):
            return None
        text_id = str(user_id)
        if (
            not text_id.isascii() or not text_id.isdigit()
            or len(text_id) > 10
            or not 0 < int(text_id) <= 2147483647
        ):
            return None
        queryset = Tpo.objects.filter(tpo_id=int(text_id))
    else:
        return None

    if lock:
        queryset = queryset.select_for_update()
    return queryset.first()


def generate_token(user_id, role, account=None):
    if account is None:
        account = account_for_role(user_id, role)
    if account is None:
        raise InvalidToken("Account unavailable")

    check_onboarding(account, role)

    token = AccessToken()
    token.set_exp(lifetime=ACCESS_TOKEN_LIFETIME)
    token["user_id"] = str(account.reg_no) if role == "student" else account.tpo_id
    token["role"] = role
    if role == "tpo":
        token["staff_role"] = "HOD" if account.role == "HoD" else account.role
    token["purpose"] = "access"
    token["password_stamp"] = password_stamp(account.password)
    return str(token)


def token_id(token):
    value = token.get(api_settings.JTI_CLAIM)
    if not isinstance(value, str) or not 1 <= len(value) <= 128:
        raise InvalidToken("Invalid token identifier")
    return value


def is_revoked(token):
    jti = token_id(token)
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT 1 FROM revoked_access_tokens WHERE jti = %s",
            [jti]
        )
        return cursor.fetchone() is not None


def revoke_token(token):
    jti = token_id(token)
    try:
        expiry = datetime.fromtimestamp(token["exp"], tz=dt_timezone.utc)
    except (KeyError, TypeError, ValueError, OverflowError, OSError) as exc:
        raise InvalidToken("Invalid token expiry") from exc

    # Retain revocations through any configured JWT validation leeway.
    leeway = api_settings.LEEWAY
    if not isinstance(leeway, timedelta):
        leeway = timedelta(seconds=max(0, leeway))
    expiry += max(leeway, timedelta(0))

    with connection.cursor() as cursor:
        cursor.execute(
            "DELETE FROM revoked_access_tokens WHERE expires_at <= %s",
            [timezone.now()]
        )
        cursor.execute(
            """
            INSERT INTO revoked_access_tokens (jti, expires_at)
            VALUES (%s, %s)
            ON CONFLICT (jti) DO NOTHING
            """,
            [jti, expiry]
        )


def validate_access_account(token, lock=False):
    if token.get("purpose") != "access" or is_revoked(token):
        raise InvalidToken("Token is no longer valid")

    role = token.get("role")
    account = account_for_role(token.get("user_id"), role, lock=lock)

    if account is None:
        raise InvalidToken("Account unavailable")

    check_onboarding(account, role)

    stamp = token.get("password_stamp")
    if not isinstance(stamp, str) or not constant_time_compare(
        stamp, password_stamp(account.password)
    ):
        raise InvalidToken("Session expired. Log in again.")

    return account


class AtlantixJWTAuthentication(JWTStatelessUserAuthentication):
    """Verify signature/expiry using SimpleJWT, then validate the session."""

    def get_user(self, validated_token):
        validate_access_account(validated_token)
        return super().get_user(validated_token)
