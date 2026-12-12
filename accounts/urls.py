from django.urls import path
from .views import Login, Signup, changePassword, resetPassword, validateOTP

urlpatterns = [
    path("signup/", Signup.as_view(), name="signup"),
    path("logon/", Login.as_view(), name="login"),
    path("resetpw/", resetPassword.as_view(), name="resetPassword"),
    path("validate/", validateOTP.as_view(), name="checkOTP"),
    path("newpw/", changePassword.as_view(), name="changePassword")
]