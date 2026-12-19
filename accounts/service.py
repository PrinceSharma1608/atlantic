"""Atlantix accounts business logic."""

import logging
import re
import secrets
import string
from collections.abc import Mapping
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import (
    check_password,
    identify_hasher,
    is_password_usable,
    make_password,
)
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core import signing
from django.core.validators import validate_email as validate_email_syntax
from django.db import DatabaseError, IntegrityError, connection, transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac

from rest_framework import status
from rest_framework.exceptions import (
    APIException,
    AuthenticationFailed,
    ValidationError,
)

from database.models import Students, Tpo, StudentAcademics, EmailOtps, RegistrationBatch
from .mailer import send_email
from .Auth import (
    STAFF_ROLES,
    generate_token,
    password_stamp,
    validate_access_account,
    account_for_role,
)

logger = logging.getLogger(__name__)

OTP_TTL = timedelta(minutes=5)
OTP_RESEND_COOLDOWN = timedelta(seconds=60)
OTP_MAX_ATTEMPTS = 5
FIRST_PASSWORD_TOKEN_TTL = 600
FIRST_PASSWORD_TOKEN_SALT = "atlantix.first-password.v1"
ROLE_SELECTION_SALT = "atlantix.staff-role.v1"
STUDENT_EMAIL_PATTERN = r"[a-z]+\.((?:2[3-9]|[3-9][0-9])[0-9]{8})@muj\.manipal\.edu"


class MailUnavailable(APIException):
    status_code = 503
    default_detail = "Unable to send email. Please try again."


class AlreadyRegistered(APIException):
    status_code = 409
    default_detail = "Already registered"


def validate_payload(data):
    if not isinstance(data, Mapping):
        raise ValidationError("Expected a JSON object")


def normalize_email(email):
    if not isinstance(email, str):
        raise ValidationError({"email": "Valid email is required"})
    email = email.strip().lower()
    if not email or len(email) > 254:
        raise ValidationError({"email": "Valid email is required"})
    return email


def _email_role(email):
    try:
        validate_email_syntax(email)
    except DjangoValidationError:
        return None
    return {
        "muj.manipal.edu": "student",
        "jaipur.manipal.edu": "tpo",
    }.get(email.rsplit("@", 1)[-1])


def validate_email(email):
    """Keep original API helper convention: 0 valid, 1 invalid."""
    if not isinstance(email, str):
        return 1
    return 0 if re.fullmatch(STUDENT_EMAIL_PATTERN, email.strip().lower()) else 1


def generate_password():
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(16))


def send_pw(password, email):
    subject = "MUJ Atlantic Registration"
    message = f"""Welcome to MUJ Atlantic.

Your temporary login credentials are:

Email: {email}
Password: {password}

Please change your password after your first login.

Regards,
Team Atlantic
"""
    try:
        return (
            status.HTTP_200_OK if send_email(email, subject, message) == 1
            else status.HTTP_503_SERVICE_UNAVAILABLE
        )
    except Exception:
        logger.warning("Registration email delivery failed")
        return status.HTTP_503_SERVICE_UNAVAILABLE


def _master_student_details(reg_no, email):
    # Directory data is optional and must never be copied to another mailbox.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT first_name, last_name, degree, course, specialization,
                   joining_year, email
            FROM master_directory
            WHERE reg_no = %s
            """,
            [reg_no]
        )
        record = cursor.fetchone()
        if record is None:
            return None, None, None

        first_name, last_name, degree, course, specialization, joining_year, official_email = record

        if not official_email or official_email.strip().lower() != email:
            return None, None, None

        name = " ".join(
            part.strip() for part in (first_name, last_name)
            if part and part.strip()
        ) or None

        program_id = None
        if degree and course:
            cursor.execute(
                """
                SELECT p.program_id
                FROM programs p
                JOIN degrees d ON p.degree_id = d.degree_id
                WHERE REGEXP_REPLACE(UPPER(d.degree_code), '[^A-Z0-9]', '', 'g')
                    = REGEXP_REPLACE(UPPER(%s), '[^A-Z0-9]', '', 'g')
                AND LOWER(TRIM(p.course_name)) = LOWER(TRIM(%s))
                AND LOWER(NULLIF(TRIM(p.specialization), ''))
                    IS NOT DISTINCT FROM LOWER(NULLIF(TRIM(%s), ''))
                AND p.mode = 'REGULAR'
                AND p.is_active = TRUE
                """,
                [degree, course, specialization]
            )
            programs = cursor.fetchall()
            if len(programs) == 1:
                program_id = programs[0][0]

        return name if name and len(name) <= 150 else None, program_id, joining_year


def _student_prefill(reg_no, email, batch_year):
    try:
        # A failed optional lookup must not abort the signup transaction.
        with transaction.atomic():
            name, program_id, joining_year = _master_student_details(reg_no, email)
    except DatabaseError:
        logger.warning("Student directory lookup unavailable, skipping prefill")
        return None, None
    if joining_year is not None and joining_year != batch_year:
        return None, None
    return name, program_id


def _signup_tpo(email, name):
    if name is None:
        name = email.split("@", 1)[0].replace(".", " ").title()
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 150:
        raise ValidationError({"name": "Enter a name of up to 150 characters"})

    try:
        with transaction.atomic():
            if Tpo.objects.filter(email__iexact=email).exists():
                raise AlreadyRegistered()
            password = generate_password()
            Tpo.objects.create(
                email=email, name=name.strip(), role=None,
                password_change_required=True, password=make_password(password)
            )
            if send_pw(password, email) != status.HTTP_200_OK:
                raise MailUnavailable()
    except IntegrityError:
        if Tpo.objects.filter(email__iexact=email).exists():
            raise AlreadyRegistered()
        raise

    return {"message": "Password sent successfully"}


def signup(data):
    validate_payload(data)
    email = normalize_email(data.get("email"))
    role = _email_role(email)
    if role == "tpo":
        return _signup_tpo(email, data.get("name"))
    match = re.fullmatch(STUDENT_EMAIL_PATTERN, email)
    if role != "student" or not match:
        raise ValidationError({"email": "Invalid university email"})

    reg_no = match.group(1)
    batch_year = 2000 + int(reg_no[:2])

    try:
        with transaction.atomic():
            if (
                Students.objects.filter(reg_no=reg_no).exists()
                or Students.objects.filter(email__iexact=email).exists()
            ):
                raise AlreadyRegistered()

            if not RegistrationBatch.objects.filter(batch_year=batch_year, enabled=True).exists():
                raise ValidationError({"email": f"Registration is closed for batch {batch_year}"})
            name, program_id = _student_prefill(reg_no, email, batch_year)
            password = generate_password()

            Students.objects.create(
                reg_no=reg_no,
                name=name,
                email=email,
                password=make_password(password),
                is_active=True,
                last_login=None,
                created_at=timezone.now()
            )

            StudentAcademics.objects.create(
                reg_no_id=reg_no,
                program_id=program_id,
                admission_year=batch_year,
                active_backlogs=0,
                total_backlogs=0,
                lateral_entry=None,
                education_gap_years=0,
                profile_verified=0
            )

            # Roll back the student and academics if email delivery fails.
            if send_pw(password, email) != status.HTTP_200_OK:
                raise MailUnavailable()

    except IntegrityError:
        # Concurrent registration must return a conflict, not a 500.
        if (
            Students.objects.filter(reg_no=reg_no).exists()
            or Students.objects.filter(email__iexact=email).exists()
        ):
            raise AlreadyRegistered()
        raise

    return {"message": "Password sent successfully"}


# ==========================================
# PASSWORD VALIDATION / LEGACY UPGRADE
# ==========================================

def _valid_current_password(value):
    return isinstance(value, str) and 1 <= len(value) <= 256


def _password_matches(account, password, upgrade=False):
    if not _valid_current_password(password):
        return False
    stored = account.password
    if not isinstance(stored, str) or not is_password_usable(stored):
        return False

    try:
        identify_hasher(stored)
    except ValueError:
        # Existing Atlantix accounts stored plaintext. Upgrade only explicitly
        # identified legacy raw values, never compare a submitted password to
        # an encoded password (including an unknown/malformed encoding).
        if (
            "$" in stored
            or not getattr(settings, "ATLANTIX_ALLOW_LEGACY_PLAINTEXT_PASSWORDS", True)
        ):
            return False
        if not constant_time_compare(stored, password):
            return False
        if upgrade:
            account.password = make_password(password)
            account.save(update_fields=["password"])
        return True

    return check_password(password, stored)


def _validate_new_password(password, account=None):
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ValidationError({"new_password": "Password must contain 8 to 128 characters"})

    try:
        validate_password(password, user=account)
    except DjangoValidationError as exc:
        raise ValidationError({"new_password": exc.messages}) from exc

    if account is not None and _password_matches(account, password):
        raise ValidationError({"new_password": "Choose a different password"})


def _needs_password_change(account, role):
    return account.last_login is None if role == "student" else account.password_change_required


def _challenge(account, role, purpose, salt):
    return signing.dumps({
        "role": role,
        "user_id": account.pk,
        "purpose": purpose,
        "password_stamp": password_stamp(account.password),
    }, salt=salt)


def _locked_challenge_account(data, field, purpose, salt):
    challenge = data.get(field)
    if not isinstance(challenge, str) or not challenge or len(challenge) > 4096:
        raise ValidationError({field: "Token is required"})
    try:
        payload = signing.loads(challenge, salt=salt, max_age=FIRST_PASSWORD_TOKEN_TTL)
    except (signing.BadSignature, TypeError, ValueError) as exc:
        raise AuthenticationFailed("Invalid or expired onboarding token") from exc
    if not isinstance(payload, dict) or payload.get("purpose") != purpose:
        raise AuthenticationFailed("Invalid onboarding token")

    # Preserve student challenges issued before staff onboarding was added.
    role = payload.get("role", "student")
    user_id = payload.get("user_id", payload.get("reg_no"))
    account = account_for_role(user_id, role, lock=True)
    stamp = payload.get("password_stamp")
    if (
        account is None
        or not isinstance(stamp, str)
        or not constant_time_compare(stamp, password_stamp(account.password))
    ):
        raise AuthenticationFailed("Onboarding token no longer valid")
    return account, role


def _role_prompt(account):
    return {
        "role": "tpo",
        "first_login": True,
        "password_change_required": False,
        "role_selection_required": True,
        "available_roles": list(STAFF_ROLES),
        "role_selection_token": _challenge(account, "tpo", "select_role", ROLE_SELECTION_SALT),
        "expires_in": FIRST_PASSWORD_TOKEN_TTL,
    }


def _session(account, role):
    result = {
        "token": generate_token(account.pk, role, account=account),
        "first_login": False,
        "password_change_required": False,
        "role": role,
    }
    if role == "tpo":
        result["staff_role"] = "HOD" if account.role == "HoD" else account.role
        result["role_selection_required"] = False
    return result


@transaction.atomic
def select_staff_role(data):
    validate_payload(data)
    account, role = _locked_challenge_account(
        data, "role_selection_token", "select_role", ROLE_SELECTION_SALT
    )
    if role != "tpo" or account.password_change_required or account.role is not None:
        raise AuthenticationFailed("Role selection is no longer available")
    choice = data.get("role")
    if not isinstance(choice, str) or choice not in STAFF_ROLES:
        raise ValidationError({"role": "Choose TPO, HOD or Admin"})
    account.role = STAFF_ROLES[choice]
    account.save(update_fields=["role"])
    return _session(account, role)


def _login_account(email, lock=True):
    role = _email_role(email)
    if role == "student":
        queryset = Students.objects.filter(email__iexact=email, is_active=True)
    elif role == "tpo":
        queryset = Tpo.objects.filter(email__iexact=email)
    else:
        return None, None

    if lock:
        queryset = queryset.select_for_update()
    return queryset.first(), role


@transaction.atomic
def login(data):
    validate_payload(data)
    email = normalize_email(data.get("email"))
    password = data.get("password")
    if not _valid_current_password(password):
        raise ValidationError({"password": "Password is required or invalid"})

    account, role = _login_account(email)
    if account is None:
        # Roughly match hashing cost for nonexistent accounts.
        make_password(password)
        raise AuthenticationFailed("Invalid credentials")

    if not _password_matches(account, password, upgrade=True):
        raise AuthenticationFailed("Invalid credentials")

    if _needs_password_change(account, role):
        return {
            "first_login": True,
            "password_change_required": True,
            "password_change_token": _challenge(
                account, role, "first_password", FIRST_PASSWORD_TOKEN_SALT
            ),
            "expires_in": FIRST_PASSWORD_TOKEN_TTL
        }

    if role == "tpo" and account.role is None:
        return _role_prompt(account)
    if role == "student":
        account.last_login = timezone.now()
        account.save(update_fields=["last_login"])
    return _session(account, role)


def _save_replacement_password(account, role, new_password):
    _validate_new_password(new_password, account)
    account.password = make_password(new_password)
    fields = ["password"]
    if role == "student" and account.last_login is None:
        account.last_login = timezone.now()
        fields.append("last_login")
    elif role == "tpo" and account.password_change_required:
        account.password_change_required = False
        fields.append("password_change_required")
    account.save(update_fields=fields)


@transaction.atomic
def change_initial_password(data):
    validate_payload(data)
    account, role = _locked_challenge_account(
        data, "password_change_token", "first_password", FIRST_PASSWORD_TOKEN_SALT
    )
    if not _needs_password_change(account, role):
        raise AuthenticationFailed("Password-change token no longer valid")

    _save_replacement_password(account, role, data.get("new_password"))
    EmailOtps.objects.filter(email__iexact=account.email).delete()
    result = _role_prompt(account) if role == "tpo" else _session(account, role)
    return {"message": "Password changed successfully", **result}


@transaction.atomic
def change_authenticated_password(token, data):
    validate_payload(data)

    # Recheck token/password stamp under the account lock to prevent
    # concurrent password changes from both succeeding.
    account = validate_access_account(token, lock=True)
    role = token.get("role")

    current_password = data.get("current_password")
    if not _password_matches(account, current_password):
        raise AuthenticationFailed("Current password is incorrect")

    new_password = data.get("new_password")
    _validate_new_password(new_password, account)
    account.password = make_password(new_password)

    if role == "student":
        account.last_login = timezone.now()
        account.save(update_fields=["password", "last_login"])
    else:
        account.save(update_fields=["password"])

    EmailOtps.objects.filter(email__iexact=account.email).delete()
    return {"message": "Password changed successfully", **_session(account, role)}


# ==========================================
# FORGOT PASSWORD / OTP
# ==========================================

def _otp_digest(email, otp):
    return salted_hmac(
        "atlantix.password-reset.otp",
        f"{email.lower()}:{otp}",
        algorithm="sha256"
    ).hexdigest()


def _valid_otp(otp):
    if isinstance(otp, bool) or not isinstance(otp, (int, str)):
        return False
    return re.fullmatch(r"[0-9]{7}", str(otp)) is not None


def reset_pw(email):
    """Always return the same public status for known/unknown addresses."""
    email = normalize_email(email)

    try:
        with transaction.atomic():
            account, _ = _login_account(email)
            if account is None:
                return status.HTTP_200_OK

            email = account.email.lower()
            now = timezone.now()

            existing = EmailOtps.objects.select_for_update().filter(email=email).first()

            # Silent cooldown, including an OTP whose attempts are exhausted.
            if existing and now < existing.created_at + OTP_RESEND_COOLDOWN:
                return status.HTTP_200_OK

            otp = str(secrets.randbelow(9000000) + 1000000)
            EmailOtps.objects.update_or_create(
                email=email,
                defaults={
                    "otp": _otp_digest(email, otp),
                    "attempts": 0,
                    "created_at": now
                }
            )

            try:
                result = send_email(
                    email,
                    "MUJ Atlantic Password Reset",
                    f"Your password reset OTP is {otp}. It expires in 5 minutes. "
                    f"You have {OTP_MAX_ATTEMPTS} attempts."
                )
            except Exception as exc:
                raise MailUnavailable() from exc

            if result != 1:
                raise MailUnavailable()

    except MailUnavailable:
        # Roll back the OTP if email delivery fails. Keep public response
        # generic so the endpoint does not expose account existence.
        logger.warning("Password reset email delivery failed")

    return status.HTTP_200_OK


def _validate_locked_otp(account, otp):
    """The account row must already be locked in an atomic transaction."""
    email = account.email.lower()
    record = EmailOtps.objects.select_for_update().filter(email=email).first()

    if record is None:
        return None

    if timezone.now() >= record.created_at + OTP_TTL:
        record.delete()
        return None

    if record.attempts >= OTP_MAX_ATTEMPTS:
        return None

    if _valid_otp(otp) and constant_time_compare(
        str(record.otp), _otp_digest(email, str(otp))
    ):
        return record

    record.attempts += 1
    record.save(update_fields=["attempts"])
    return None


@transaction.atomic
def validate_otp(email, otp):
    email = normalize_email(email)
    account, _ = _login_account(email)
    if account is None:
        return False
    # A successful preview must not consume the reset OTP.
    return _validate_locked_otp(account, otp) is not None


def check(email, otp):
    # Retain helper name for compatibility; never consume an OTP separately
    # from the password update.
    return validate_otp(email, otp)


@transaction.atomic
def reset_password(data):
    validate_payload(data)
    email = normalize_email(data.get("email"))
    otp = data.get("otp")
    new_password = data.get("new_password")
    _validate_new_password(new_password)

    account, role = _login_account(email)
    if account is None:
        return False

    record = _validate_locked_otp(account, otp)
    if record is None:
        # Returning rather than raising preserves the failed-attempt update.
        return False

    _save_replacement_password(account, role, new_password)
    record.delete()

    return True
