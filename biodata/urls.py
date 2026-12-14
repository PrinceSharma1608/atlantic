from .views import (
    PersonalDetails,
    AcademicDetails,
    OtherQualifications,
    Degrees,
    Programs,
    Resumes
)
from django.urls import path

urlpatterns = [
    path("personal/", PersonalDetails.as_view(), name="personal-details"),
    path("academic/", AcademicDetails.as_view(), name="academic-details"),
    path("qualifications/", OtherQualifications.as_view(), name="qualifications"),
    path("degrees/", Degrees.as_view(), name="degrees"),
    path("programs/", Programs.as_view(), name="programs"),
    path("resumes/", Resumes.as_view(), name="resumes"),
]