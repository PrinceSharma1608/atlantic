from django.urls import path
from . import views

urlpatterns = [
    path("jobs/", views.ListJobs.as_view()),
    path("jobs/<int:job_id>/apply/", views.ApplyJob.as_view()),
    path("applications/", views.MyApplications.as_view()),
    path("applications/<int:job_id>/", views.ManageApplication.as_view()),
    path("applications/<int:job_id>/updates/", views.ApplicationUpdates.as_view()),
    path("my-placements/", views.MyPlacements.as_view()),
]
