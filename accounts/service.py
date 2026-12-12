import re
import os
from mailer import send_email
def generate_password():
    password = ""
    while len(password) < 8:
        number = os.urandom(1)[0]
        # Avoid biased character selection
        if number >= 208:
            continue
        number = number % 52
        if number < 26:
            password += chr(65 + number)
        else:
            password += chr(97 + number - 26)
    return password

def validate_email(email):
    pattern = r"[a-zA-Z]+\.[0-9]{10}@muj\.manipal\.edu"
    return 0 if re.fullmatch(pattern, email) else 1

def send_pw():
   send_email()

def reset_pw():
