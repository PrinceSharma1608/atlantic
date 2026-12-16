from django.urls import path
from .views import CreateJobPosting

urlpatterns = [
    path("jobs/create/", CreateJobPosting.as_view()),
]