from django.urls import path
from . import views

urlpatterns = [
    path("signup/", views.Signup.as_view()),
    path("login/", views.Login.as_view()),
    path("resetpw/", views.resetPassword.as_view()),
    path("validateotp/", views.validateOTP.as_view()),
    path("newpw/", views.changePassword.as_view()),
    path("change-password/", views.ChangePassword.as_view()),
    path("select-role/", views.SelectRole.as_view(), name="select-role"),
    path("logout/", views.Logout.as_view()),
]
