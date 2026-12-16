from django.urls import path
from .views import CreateJobPosting
from .views import JobApplicants
from .views import TpoDashboard
from .views import ManageJob
urlpatterns = [
    path("jobs/create/", CreateJobPosting.as_view()),
    path( "jobs/<int:job_id>/applicants/",JobApplicants.as_view()),
    path("jobs/<int:job_id>/manage/", ManageJob.as_view()),
    path("dashboard/", TpoDashboard.as_view()),
    
]