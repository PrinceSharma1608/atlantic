from django.core.mail import send_mail
from django.conf import settings


def send_email(email, subject, message):

    return send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[email],
        fail_silently=False,
        using="default"
    )