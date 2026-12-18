from django.contrib import admin
from django.urls import path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView
from django.urls import path, include
urlpatterns = [
    path('admin/', admin.site.urls),
     # Swagger Configuration
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),

    path('swagger/', SpectacularSwaggerView.as_view(
        url_name='schema'
    ), name='swagger-ui'),

    path('redoc/', SpectacularRedocView.as_view(
        url_name='schema'
    ), name='redoc'),
    path("accounts/", include("accounts.urls")),
    path("biodata/", include("biodata.urls")),
    path("tpo/", include("tpo.urls")),
    path("placements/", include("placements.urls")),
    path("dash/", include("dash.urls")),
]
