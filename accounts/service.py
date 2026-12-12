import re
import os
import logging
import secrets
from .mailer import send_email
from rest_framework import status
from database.models import EmailOtps as OTP
from datetime import timedelta
from django.utils import timezone
from django.db import transaction
from database.models import EmailOtps

logger = logging.getLogger(__name__)

def generate_password():
    password = ""
    while len(password) < 8:
        number = os.urandom(1)[0]
        if number >= 208:
            continue
        number = number % 52
        if number < 26:
            password += chr(65 + number)
        else:
            password += chr(97 + number - 26)
    return password

def validate_email(email):
    if not isinstance(email, str):
        return 1
    pattern = r"^[a-zA-Z]+\.(24[0-9]{8})@muj\.manipal\.edu$"
    return 0 if re.fullmatch(pattern, email) else 1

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
        result = send_email(email, subject, message)
        if result == 1:
            return status.HTTP_200_OK
        return status.HTTP_503_SERVICE_UNAVAILABLE

    except Exception:
        logger.exception("Failed to send registration email")
        return status.HTTP_503_SERVICE_UNAVAILABLE

# Reset password
def reset_pw(email):
    otp=secrets.randbelow(9000000) + 1000000
    OTP.objects.update_or_create(
        email=email,
        defaults={
            "otp": str(otp),
            "attempts": 0,
            "created_at": timezone.now()
        }
    )
    message = f"""Your OTP for password reset is: {otp}

                You only have three attempts for this OTP
                Regards,
                Team Atlantic
                """
    subject = "MUJ Atlantic Password Reset"

    result = send_email(email, subject, message)
    if result == 1:
                return status.HTTP_200_OK
    else:
         return status.HTTP_503_SERVICE_UNAVAILABLE




@transaction.atomic
def validate_otp(email, otp):

    record = OTP.objects.select_for_update().filter(
        email=email
    ).order_by("-created_at", "-id").first()
    # 1. Check whether email exists in OTP table
    if record is None:
        return False
    # 2. Check whether OTP has expired (5 minutes)
    if timezone.now() >= record.created_at + timedelta(minutes=5):
        record.delete()
        return False

    # 3. Check maximum attempts
    if record.attempts >= 5:
        record.delete()
        return False

    # 4. Validate OTP
    if record.otp == str(otp):
        record.attempts =5
        return True
    # 5. Incorrect OTP
    record.attempts += 1
    if record.attempts >= 5:
        record.delete()
    else:
        record.save(update_fields=["attempts"])
    return False

def check(email, otp):
    deleted_count, _ = OTP.objects.filter(
        email=email,
        otp=str(otp)
    ).delete()

    return deleted_count > 0


    