from django.urls import path
from . import views

urlpatterns = [
    path("registration-batches/", views.RegistrationBatches.as_view(), name="registration-batches"),
    path("semesters/", views.SemesterSettings.as_view(), name="semester-settings"),
    path("jobs/create/", views.CreateJobPosting.as_view()),
    path("jobs/", views.ListJobPostings.as_view()),
    path("jobs/<int:job_id>/manage/", views.ManageJob.as_view()),
    path("jobs/<int:job_id>/applicants/", views.JobApplicants.as_view()),
    path("jobs/<int:job_id>/applicants/import/",
         views.JobSpreadsheetImport.as_view(kind="applicants"), name="import-applicants"),
    path("jobs/<int:job_id>/updates/", views.JobUpdates.as_view()),
    path("jobs/<int:job_id>/placements/", views.PlacementResults.as_view()),
    path("jobs/<int:job_id>/placements/import/",
         views.JobSpreadsheetImport.as_view(kind="placements"), name="import-placements"),
    path("reports/", views.GenerateReport.as_view()),
    path("announcements/", views.Announcements.as_view()),
path("correction-requests/", views.ProfileCorrectionRequests.as_view()),

path("students/<str:reg_no>/profile/", views.ManageStudentProfile.as_view()),
]
