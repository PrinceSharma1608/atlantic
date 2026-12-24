from django.urls import path
from . import views

urlpatterns = [
    path("activity/", views.StudentActivity.as_view(), name="student-activity"),
    path("progress/", views.ProfileProgress.as_view(), name="profile-progress"),
    path("options/", views.ProfileOptions.as_view(), name="profile-options"),
    path("personal/", views.PersonalDetails.as_view()),
    path("academic/", views.AcademicDetails.as_view()),
    path("qualifications/", views.OtherQualifications.as_view()),
    path("degrees/", views.Degrees.as_view()),
    path("programs/", views.Programs.as_view()),
    path("resumes/", views.Resumes.as_view()),
    path("resumes/upload/", views.ResumeUpload.as_view(), name="resume-upload"),
    path("resumes/<int:file_id>/", views.ResumeFile.as_view(), name="resume-file"),
    path(
    "correction-requests/",
    views.ProfileCorrectionRequests.as_view()
),

]
