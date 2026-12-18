import requests
from django.conf import settings


def send_email(email, subject, message):

    url = "https://api.sender.net/v2/message/send"

    headers = {
        "Authorization": f"Bearer {settings.SENDER_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json"
    }

    payload = {
        "from": {
            "email": settings.SENDER_EMAIL,
            "name": settings.SENDER_NAME
        },
        "to": {
            "email": email
        },
        "subject": subject,
        "text": message
    }

    try:
        response = requests.post(
            url,
            headers=headers,
            json=payload,
            timeout=10
        )

        return 200 <= response.status_code < 300

    except requests.RequestException:
        return False