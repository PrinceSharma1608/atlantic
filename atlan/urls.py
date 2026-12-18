from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/accounts/", include("accounts.urls")),
    path("api/biodata/", include("biodata.urls")),
    path("api/tpo/", include("tpo.urls")),
    path("api/placement/", include("placements.urls")),
    path("api/dash/", include("dash.urls")),
]
