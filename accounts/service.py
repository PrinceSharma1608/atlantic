import re
import os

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
    return re.fullmatch(pattern, email) is not None