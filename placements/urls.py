from django.urls import path
from .views import ApplyJob, ListJobs 

urlpatterns = [
    path("jobs/", ListJobs.as_view()),
    path("jobs/<int:job_id>/apply/", ApplyJob.as_view()),
]