from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.Auth import AtlantixJWTAuthentication
from . import filemanager


class FileView(APIView):
    authentication_classes = [AtlantixJWTAuthentication]
    permission_classes = [IsAuthenticated]


class FileCollection(FileView):
    def get(self, request):
        return Response(filemanager.list_files(request))

    def post(self, request):
        return Response(filemanager.upload_file(request, request.FILES.get("file")), status=201)


class FileDetail(FileView):
    def get(self, request, file_id):
        return Response(filemanager.view_file(request, file_id))

    def delete(self, request, file_id):
        return Response(filemanager.delete_file(request, file_id))
