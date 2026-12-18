from django.urls import path

from .views import (
    CreateJobPosting,
    ListJobPostings,
    ManageJob,
    JobApplicants,
    JobUpdates,
    PlacementResults, Announcements, GenerateReport
)

urlpatterns = [
    path("jobs/create/", CreateJobPosting.as_view()),
    path("jobs/", ListJobPostings.as_view()),
    path("jobs/<int:job_id>/manage/", ManageJob.as_view()),
    path("jobs/<int:job_id>/applicants/", JobApplicants.as_view()),
    path("jobs/<int:job_id>/updates/", JobUpdates.as_view()),
    path("jobs/<int:job_id>/placements/", PlacementResults.as_view()),
    path("announcements/", Announcements.as_view()),
    path("reports/", GenerateReport.as_view()),
    

]