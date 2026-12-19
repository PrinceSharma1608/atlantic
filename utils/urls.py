from django.urls import path

from .views import FileCollection, FileDetail

urlpatterns = [
    path("", FileCollection.as_view(), name="files"),
    path("<int:file_id>/", FileDetail.as_view(), name="file-detail"),
]
