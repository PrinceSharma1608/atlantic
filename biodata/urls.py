from django.urls import path
from . import views

urlpatterns = [
    path("personal/", views.PersonalDetails.as_view()),
    path("academic/", views.AcademicDetails.as_view()),
    path("qualifications/", views.OtherQualifications.as_view()),
    path("degrees/", views.Degrees.as_view()),
    path("programs/", views.Programs.as_view()),
    path("resumes/", views.Resumes.as_view()),
    path(
    "correction-requests/",
    views.ProfileCorrectionRequests.as_view()
),

]
