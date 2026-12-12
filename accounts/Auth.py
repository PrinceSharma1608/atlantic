from rest_framework_simplejwt.tokens import AccessToken

def generate_token(user_id, role):
    token = AccessToken()

    token["user_id"] = str(user_id)
    token["role"] = role

    return str(token)