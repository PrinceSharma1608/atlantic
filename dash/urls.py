from django.urls import path

from .views import (
    TpoDashboard,
    StudentDashboard
)


urlpatterns = [

    path(
        "tpo/",
        TpoDashboard.as_view()
    ),

    path(
        "student/",
        StudentDashboard.as_view()
    )

]