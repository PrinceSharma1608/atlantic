from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .serializers import InboxFilters, Submission


def require_admin(request):
    if services.reporter_role(request.auth) != "Admin":
        raise PermissionDenied("Admin access only")


class FeedbackView(APIView):
    def post(self, request):
        body = Submission(data=request.data)
        body.is_valid(raise_exception=True)
        return Response(services.submit_feedback(request.auth, body.validated_data), status=201)

    def get(self, request):
        require_admin(request)
        filters = InboxFilters(data=request.query_params)
        filters.is_valid(raise_exception=True)
        return Response(services.inbox(filters.validated_data), headers={"Cache-Control": "private, no-store"})


class AdminDashboard(APIView):
    def get(self, request):
        require_admin(request)
        return Response(services.dashboard(), headers={"Cache-Control": "private, no-store"})
