from django.urls import path

from .views import AdminDashboard, FeedbackView

urlpatterns = [
    path("feedback/", FeedbackView.as_view(), name="admin-feedback"),
    path("dashboard/", AdminDashboard.as_view(), name="admin-dashboard"),
]
