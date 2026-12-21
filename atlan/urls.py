from django.contrib import admin
from django.urls import path, include
from biodata.views import StudentNotifications

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/accounts/", include("accounts.urls")),
    path("api/files/", include("utils.urls")),
    path("api/notifications/", StudentNotifications.as_view(), name="student-notifications"),
    path("api/biodata/", include("biodata.urls")),
    path("api/tpo/", include("tpo.urls")),
    path("api/placement/", include("placements.urls")),
    path("api/dash/", include("dash.urls")),
    path("api/admin/", include("admin.urls")),
]
