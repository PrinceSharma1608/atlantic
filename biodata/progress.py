"""The student portal and login use the same profile checklist."""
from django.db.models import Exists, OuterRef

from database.models import QualificationDocuments, StudentResumes, StudentSemesterResults, Students


def student_with_progress(reg_no):
    documents = QualificationDocuments.objects.filter(qualification__reg_no_id=OuterRef("pk"))
    return Students.objects.select_related(
        "studentpersonal", "studentacademics__program__degree",
    ).annotate(
        has_grade=Exists(StudentSemesterResults.objects.filter(
            reg_no_id=OuterRef("pk"), sgpa__isnull=False)),
        class10=Exists(documents.filter(qualification__qualification_type="CLASS_10")),
        class12=Exists(documents.filter(qualification__qualification_type="CLASS_12")),
        resume=Exists(StudentResumes.objects.filter(reg_no_id=OuterRef("pk"))),
    ).get(pk=reg_no)


def profile_progress(student):
    personal = getattr(student, "studentpersonal", None)
    academic = getattr(student, "studentacademics", None)
    identity = {"name": (student.name or "").strip(), **{
        key: getattr(personal, key, None)
        for key in ("personal_email", "phone_no", "date_of_birth", "gender")
    }}
    study = {key: getattr(academic, key, None)
             for key in ("program_id", "admission_year", "graduation_year")}
    study["sgpa"] = student.has_grade
    checks = {**identity, **study, "class_10": student.class10,
              "class_12": student.class12, "resume": student.resume}
    completed = [key for key, value in checks.items() if value]
    return {
        "completed": len(completed), "total": len(checks), "completed_keys": completed,
        "missing_fields": [key for key, value in checks.items() if not value],
        "percentage": round(100 * len(completed) / len(checks)),
        "step": 0 if not all(identity.values()) else 1 if not all(study.values()) else 2,
    }
