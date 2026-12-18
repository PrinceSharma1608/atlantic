
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from rest_framework.exceptions import (
    PermissionDenied,
    NotFound
)

from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication

from .services import (
    student_exists,

    get_personal_details,
    save_personal_details,

    get_academic_details,
    save_academic_details,

    get_qualifications,
    save_qualification,
    delete_qualification,

    get_degrees,
    get_programs,

    get_resumes,
    save_resume,
    delete_resume
)


# ==================================================
# 1. COMMON STUDENT AUTHENTICATION
# ==================================================

class StudentAPIView(APIView):

    authentication_classes = [
        JWTStatelessUserAuthentication
    ]

    permission_classes = [
        IsAuthenticated
    ]

    def initial(self, request, *args, **kwargs):

        super().initial(
            request,
            *args,
            **kwargs
        )

        # Only students can access Biodata APIs
        if request.auth.get("role") != "student":

            raise PermissionDenied(
                "Student access only"
            )

        # Extract registration number from JWT
        self.reg_no = request.auth.get(
            "user_id"
        )

        if not self.reg_no:

            raise PermissionDenied(
                "Invalid student identity"
            )

        # Check whether student exists and is active
        if not student_exists(self.reg_no):

            raise NotFound(
                "Student not found"
            )


# ==================================================
# 2. PERSONAL DETAILS
# ==================================================

class PersonalDetails(StudentAPIView):

    def get(self, request):

        return Response(

            get_personal_details(
                self.reg_no
            )

        )

    def post(self, request):

        return Response(

            save_personal_details(

                self.reg_no,

                request.data
            )

        )


# ==================================================
# 3. ACADEMIC DETAILS
# ==================================================

class AcademicDetails(StudentAPIView):

    def get(self, request):

        return Response(

            get_academic_details(
                self.reg_no
            )

        )

    def post(self, request):

        return Response(

            save_academic_details(

                self.reg_no,

                request.data
            )

        )


# ==================================================
# 4. OTHER QUALIFICATIONS
# ==================================================

class OtherQualifications(StudentAPIView):

    def get(self, request):

        return Response(

            get_qualifications(
                self.reg_no
            )

        )

    def post(self, request):

        return Response(

            save_qualification(

                self.reg_no,

                request.data
            )

        )

    def delete(self, request):

        qualification_id = (
            request.query_params.get(
                "qualification_id"
            )
        )

        return Response(

            delete_qualification(

                self.reg_no,

                qualification_id
            )

        )


# ==================================================
# 5. DEGREES
# ==================================================

class Degrees(StudentAPIView):

    def get(self, request):

        return Response(
            get_degrees()
        )


# ==================================================
# 6. PROGRAMS
# ==================================================

class Programs(StudentAPIView):

    def get(self, request):

        degree_id = request.query_params.get(
            "degree_id"
        )

        return Response(
            get_programs(degree_id)
        )


# ==================================================
# 7. RESUMES
# ==================================================

class Resumes(StudentAPIView):

    def get(self, request):

        return Response(

            get_resumes(
                self.reg_no
            )

        )

    def post(self, request):

        return Response(

            save_resume(

                self.reg_no,

                request.data
            )

        )

    def delete(self, request):

        file_id = request.query_params.get(
            "file_id"
        )

        return Response(

            delete_resume(

                self.reg_no,

                file_id
            )

        )


from accounts.Auth import AtlantixJWTAuthentication

from utils.profile_corrections import (
    create_profile_request,
    list_profile_requests,
)


class ProfileCorrectionRequests(StudentAPIView):

    authentication_classes = [AtlantixJWTAuthentication]

    def get(self, request):

        return Response(
            list_profile_requests(
                reg_no=self.reg_no,
                status=request.query_params.get("status"),
                request_id=request.query_params.get("request_id"),
                limit=request.query_params.get("limit", 50),
                offset=request.query_params.get("offset", 0)
            )
        )

    def post(self, request):

        return Response(
            create_profile_request(
                self.reg_no,
                request.data
            ),
            status=201
        )