"""Program choices shared by student onboarding and TPO tools."""

from django.db.models import Q
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

from database.models import Programs
from .services import QUALIFICATION_TYPES, get_academic_details, get_degrees


def read_query(schema, params):
    query = schema(data=params.dict())
    if any(k not in query.fields or len(params.getlist(k)) != 1 for k in params):
        raise ValidationError("Unknown or repeated query parameter")
    query.is_valid(raise_exception=True)
    return query.validated_data


class ProgramQuery(serializers.Serializer):
    degree_id = serializers.IntegerField(min_value=1, max_value=2147483647, required=False)
    search = serializers.CharField(max_length=150, required=False)
    mode = serializers.CharField(max_length=20, required=False)


def program_choices(*, degree_id=None, search=None, mode=None, include_inactive=False):
    programs = Programs.objects.select_related("degree")
    if not include_inactive:
        programs = programs.filter(is_active=True)
    if degree_id:
        programs = programs.filter(degree_id=degree_id)
    if mode:
        programs = programs.filter(mode__iexact=mode)
    if search:
        programs = programs.filter(
            Q(course_name__icontains=search) | Q(specialization__icontains=search)
            | Q(degree__degree_code__icontains=search) | Q(degree__degree_name__icontains=search)
        )
    rows = []
    for p in programs.order_by("degree__degree_code", "course_name", "specialization", "mode", "pk"):
        parts = (p.degree.degree_code, p.course_name, p.specialization, p.mode)
        rows.append({
            "program_id": p.pk, "degree_id": p.degree_id, "degree_code": p.degree.degree_code,
            "degree_name": p.degree.degree_name, "course_name": p.course_name,
            "specialization": p.specialization, "mode": p.mode, "is_active": p.is_active,
            "max_semesters": p.max_semesters, "label": " — ".join(x for x in parts if x),
        })
    return rows


def program_options(**filters):
    programs = program_choices(**filters)
    return {"degrees": get_degrees(), "programs": programs,
            "modes": sorted({p["mode"] for p in programs if p["mode"]})}


def student_options(reg_no, params):
    choices = program_options(**read_query(ProgramQuery, params))
    academic = get_academic_details(reg_no)
    return {
        **choices,
        "qualification_types": sorted(QUALIFICATION_TYPES),
        "current_program_id": academic["program_id"],
        "available_semesters": academic["available_semesters"],
    }
