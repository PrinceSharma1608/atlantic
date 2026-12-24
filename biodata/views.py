
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from utils.notifications import student_activity, student_notifications
from .options import student_options

from rest_framework.exceptions import (
    PermissionDenied,
    NotFound
)

from accounts.Auth import AtlantixJWTAuthentication as JWTStatelessUserAuthentication

from .services import (
    validate_integer,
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
    delete_resume,
    upload_resumes,
    remove_resume_with_file,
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

class ProfileProgress(StudentAPIView):
    """Resolve the portal's 12 completion checks without loading document lists."""
    def get(self, request):
        from django.db.models import Exists, OuterRef
        from database.models import (
            Students, StudentSemesterResults, QualificationDocuments, StudentResumes,
        )

        evidence = QualificationDocuments.objects.filter(qualification__reg_no_id=OuterRef("pk"))
        row = Students.objects.filter(pk=self.reg_no).annotate(
            has_grade=Exists(StudentSemesterResults.objects.filter(
                reg_no_id=OuterRef("pk"), sgpa__isnull=False)),
            class10=Exists(evidence.filter(qualification__qualification_type="CLASS_10")),
            class12=Exists(evidence.filter(qualification__qualification_type="CLASS_12")),
            resume=Exists(StudentResumes.objects.filter(reg_no_id=OuterRef("pk"))),
        ).values(
            "name", "email", "studentpersonal__personal_email", "studentpersonal__phone_no",
            "studentpersonal__gender", "studentpersonal__date_of_birth",
            "studentacademics__program_id", "studentacademics__admission_year",
            "studentacademics__graduation_year", "has_grade", "class10", "class12", "resume",
        ).get()
        personal = {"name": row["name"]}
        academic = {"sgpa": row["has_grade"]}
        for key, value in row.items():
            if key.startswith("studentpersonal__"):
                personal[key.split("__")[1]] = value
            elif key.startswith("studentacademics__"):
                academic[key.split("__")[1]] = value
        checks = {
            **personal, **academic, "class_10": row["class10"],
            "class_12": row["class12"], "resume": row["resume"],
        }
        completed = [key for key, value in checks.items() if value]
        return Response({
            "name": row["name"], "email": row["email"],
            "completed": len(completed), "total": len(checks), "completed_keys": completed,
            "step": 0 if not all(personal.values()) else 1 if not all(academic.values()) else 2,
        })


class StudentActivity(StudentAPIView):
    def get(self, request):
        return Response(student_activity(self.reg_no), headers={"Cache-Control": "private, no-store"})


class StudentNotifications(StudentAPIView):
    def get(self, request):
        limit = validate_integer(request.query_params.get("limit", 50), "limit", 1, 100)
        offset = validate_integer(request.query_params.get("offset", 0), "offset")
        return Response(student_notifications(
            self.reg_no, limit, offset,
            announcements_only=request.query_params.get("type") == "ANNOUNCEMENT",
        ))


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

class ProfileOptions(StudentAPIView):
    def get(self, request):
        return Response(student_options(self.reg_no, request.query_params),
                        headers={"Cache-Control": "private, no-store"})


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

class ResumeUpload(StudentAPIView):
    def post(self, request):
        files = request.FILES.getlist("files") or request.FILES.getlist("file")
        return Response(upload_resumes(request, self.reg_no, files), status=201)


class ResumeFile(StudentAPIView):
    def delete(self, request, file_id):
        return Response(remove_resume_with_file(request, self.reg_no, file_id))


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
