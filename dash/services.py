from collections import Counter, defaultdict
from decimal import Decimal
from statistics import median
from datetime import datetime, time
from zoneinfo import ZoneInfo

from django.db.models import Count, Q
from django.utils import timezone
from django.utils.dateparse import parse_date, parse_datetime

from rest_framework.exceptions import ValidationError

from database.models import (
    Students,
    StudentAcademics,
    StudentQualifications,
    StudentSemesterResults,
    StudentPlacements,
    JobPostings,
    JobApplications
)

from placements.services import (
    check_eligibility,
    get_student_biodata,
    is_missing
)


IST = ZoneInfo("Asia/Kolkata")

APPLICATION_STATUSES = [
    "APPLIED",
    "SHORTLISTED",
    "REJECTED",
    "WITHDRAWN",
    "SELECTED",
    "PLACED",
    "OFFER_DECLINED"
]


# ============================================
# COMMON DASHBOARD UTILITIES
# ============================================

def calculate_percentage(value, total):

    return round(value / total * 100, 2) if total else 0


def parse_dashboard_integer(value, field):

    if value is None:
        return None

    try:
        value = int(value)

        if value <= 0:
            raise ValueError

        return value

    except (ValueError, TypeError):
        raise ValidationError(f"Invalid {field}")


def parse_dashboard_date(value, field):

    if value is None:
        return None

    try:

        parsed = parse_date(value)

        if parsed is None:
            raise ValueError

        return parsed

    except (ValueError, TypeError):
        raise ValidationError(f"Invalid {field}")


def filter_dashboard_dates(
    queryset,
    field,
    from_date,
    to_date
):

    if from_date:

        queryset = queryset.filter(
            **{f"{field}__date__gte": from_date}
        )

    if to_date:

        queryset = queryset.filter(
            **{f"{field}__date__lte": to_date}
        )

    return queryset


def calculate_package_statistics(packages):

    packages = [
        Decimal(str(package))
        for package in packages
        if package is not None and package > 0
    ]

    if not packages:

        return {
            "highest_ctc": None,
            "lowest_ctc": None,
            "average_ctc": None,
            "median_ctc": None,
            "total_packages": 0
        }

    return {
        "highest_ctc": max(packages),
        "lowest_ctc": min(packages),

        "average_ctc": round(
            sum(packages) / len(packages), 2
        ),

        "median_ctc": round(
            median(packages), 2
        ),

        "total_packages": len(packages)
    }


def calculate_package_distribution(packages):

    ranges = [
        ("Below 3 LPA", 0, 300000),
        ("3 - 5 LPA", 300000, 500000),
        ("5 - 8 LPA", 500000, 800000),
        ("8 - 12 LPA", 800000, 1200000),
        ("12 - 20 LPA", 1200000, 2000000),
        ("20 - 30 LPA", 2000000, 3000000),
        ("30 - 50 LPA", 3000000, 5000000),
        ("50 LPA and above", 5000000, None)
    ]

    return [
        {
            "label": label,
            "minimum_ctc": minimum,
            "maximum_ctc": maximum,

            "student_count": sum(
                1 for package in packages
                if package is not None
                and package > 0
                and package >= minimum
                and (
                    maximum is None
                    or package < maximum
                )
            )
        }

        for label, minimum, maximum in ranges
    ]


def get_highest_packages(records):

    highest = {}

    for reg_no, ctc in records:

        if ctc is None or ctc <= 0:
            continue

        highest[reg_no] = max(
            highest.get(reg_no, ctc),
            ctc
        )

    return highest


def get_application_status_counts(applications):

    counts = Counter(
        application.status
        for application in applications
    )

    return {
        status.lower(): counts[status]
        for status in APPLICATION_STATUSES
    }


def get_round_names(job):

    return {
        item["round_id"]: item["name"]
        for item in job.recruitment_timeline or []
    }


def dashboard_job_summary(job):

    return {
        "job_id": job.job_id,
        "company_name": job.company_name,
        "job_title": job.job_title,
        "ctc": job.ctc,
        "job_details": job.job_details,
        "opens_at": job.opens_at,
        "closes_at": job.closes_at,
        "status": job.status
    }


# ============================================
# TPO DASHBOARD
# ============================================

@timezone.override(IST)
def get_tpo_dashboard(params):

    now = timezone.now()

    # ========================================
    # 1. DASHBOARD FILTERS
    # ========================================

    batch = parse_dashboard_integer(
        params.get("batch"), "batch"
    )

    degree_id = parse_dashboard_integer(
        params.get("degree_id"), "degree_id"
    )

    program_id = parse_dashboard_integer(
        params.get("program_id"), "program_id"
    )

    from_date = parse_dashboard_date(
        params.get("from_date"), "from_date"
    )

    to_date = parse_dashboard_date(
        params.get("to_date"), "to_date"
    )

    if from_date and to_date and from_date > to_date:

        raise ValidationError(
            "from_date cannot be after to_date"
        )

    # ========================================
    # 2. STUDENT FILTERING
    # ========================================

    academics = StudentAcademics.objects.all()

    if batch is not None:

        academics = academics.filter(
            graduation_year=batch
        )

    if degree_id is not None:

        academics = academics.filter(
            program__degree_id=degree_id
        )

    if program_id is not None:

        academics = academics.filter(
            program_id=program_id
        )

    students = Students.objects.all()

    if any(
        value is not None
        for value in [batch, degree_id, program_id]
    ):

        students = students.filter(
            reg_no__in=academics.values("reg_no")
        )

    student_ids = set(
        students.values_list("reg_no", flat=True)
    )

    academics = academics.filter(
        reg_no__in=student_ids
    )

    total_students = len(student_ids)

    # ========================================
    # 3. PROFILE VERIFICATION
    # ========================================

    verified_students = (
        academics.filter(profile_verified=True)
        .values("reg_no")
        .distinct()
        .count()
    )

    # ========================================
    # 4. APPLICATIONS AND PLACEMENTS
    # ========================================

    applications = JobApplications.objects.filter(
        reg_no__in=student_ids
    )

    placements = StudentPlacements.objects.filter(
        reg_no__in=student_ids
    )

    period_applications = filter_dashboard_dates(
        applications,
        "applied_at",
        from_date,
        to_date
    )

    period_placements = filter_dashboard_dates(
        placements,
        "placed_at",
        from_date,
        to_date
    )

    placement_records = list(
        placements.values_list("reg_no", "ctc")
    )

    placed_students = {
        reg_no for reg_no, ctc in placement_records
    }

    highest_packages = get_highest_packages(
        placement_records
    )

    offer_counts = Counter(
        reg_no for reg_no, ctc in placement_records
    )

    total_placed = len(placed_students)

    # ========================================
    # 5. STUDENT STATISTICS
    # ========================================

    student_statistics = {
        "total_registered": total_students,

        "total_active_accounts": students.filter(
            is_active=True
        ).count(),

        "total_verified": verified_students,

        "total_unverified": (
            total_students - verified_students
        ),

        "total_placed": total_placed,

        "total_unplaced": (
            total_students - total_placed
        ),

        "placement_percentage": calculate_percentage(
            total_placed,
            total_students
        ),

        "students_with_applications": (
            applications.values("reg_no")
            .distinct()
            .count()
        ),

        "students_placed_in_period": (
            period_placements.values("reg_no")
            .distinct()
            .count()
        )
    }

    # ========================================
    # 6. RECRUITMENT STATISTICS
    # ========================================

    jobs = JobPostings.objects.all()

    job_statistics = jobs.aggregate(

        total_jobs=Count("job_id"),

        draft_jobs=Count(
            "job_id",
            filter=Q(status="DRAFT")
        ),

        published_jobs=Count(
            "job_id",
            filter=Q(status="PUBLISHED")
        ),

        active_jobs=Count(
            "job_id",
            filter=Q(
                status="PUBLISHED",
                opens_at__lte=now,
                closes_at__gt=now
            )
        ),

        scheduled_jobs=Count(
            "job_id",
            filter=Q(
                status="PUBLISHED",
                opens_at__gt=now
            )
        ),

        expired_jobs=Count(
            "job_id",
            filter=Q(
                status="PUBLISHED",
                closes_at__lte=now
            )
        ),

        closed_jobs=Count(
            "job_id",
            filter=Q(status="CLOSED")
        ),

        completed_jobs=Count(
            "job_id",
            filter=Q(status="COMPLETED")
        )
    )

    period_jobs = filter_dashboard_dates(
        jobs,
        "created_at",
        from_date,
        to_date
    )

    job_statistics["jobs_created_in_period"] = (
        period_jobs.count()
    )

    job_statistics["total_applications"] = (
        applications.count()
    )

    job_statistics["applications_in_period"] = (
        period_applications.count()
    )

    # ========================================
    # 7. APPLICATION STATUS STATISTICS
    # ========================================

    application_statistics = {
        status.lower(): 0
        for status in APPLICATION_STATUSES
    }

    application_counts = (
        applications.values("status")
        .annotate(total=Count("application_id"))
    )

    for item in application_counts:

        key = item["status"].lower()

        if key in application_statistics:

            application_statistics[key] = item["total"]

    # ========================================
    # 8. PACKAGE STATISTICS
    # ========================================

    period_records = list(
        period_placements.values_list(
            "reg_no",
            "ctc",
            "placed_at"
        )
    )

    period_highest_packages = get_highest_packages(
        [
            (reg_no, ctc)
            for reg_no, ctc, placed_at in period_records
        ]
    )

    packages = list(
        period_highest_packages.values()
    )

    package_statistics = calculate_package_statistics(
        packages
    )

    package_distribution = calculate_package_distribution(
        packages
    )

    # ========================================
    # 9. MULTIPLE OFFER STATISTICS
    # ========================================

    offer_distribution = Counter(
        offer_counts.values()
    )

    multiple_offer_statistics = {

        "total_confirmed_offers": len(
            placement_records
        ),

        "students_with_single_offer": sum(
            1 for count in offer_counts.values()
            if count == 1
        ),

        "students_with_multiple_offers": sum(
            1 for count in offer_counts.values()
            if count > 1
        ),

        "maximum_offers_per_student": max(
            offer_counts.values(),
            default=0
        ),

        "offer_distribution": [
            {
                "number_of_offers": count,
                "student_count": students_count
            }

            for count, students_count
            in sorted(offer_distribution.items())
        ]
    }

    # ========================================
    # 10. PROGRAM-WISE STATISTICS
    # ========================================

    program_groups = {}

    academic_records = academics.values(
        "reg_no",
        "program_id",
        "program__specialization",
        "program__degree_id",
        "program__degree__degree_name"
    )

    mapped_students = set()

    for record in academic_records:

        reg_no = record["reg_no"]

        mapped_students.add(reg_no)

        program = record["program_id"]

        if program not in program_groups:

            program_groups[program] = {
                "program_id": program,

                "degree_id": record[
                    "program__degree_id"
                ],

                "degree_name": record[
                    "program__degree__degree_name"
                ],

                "specialization": record[
                    "program__specialization"
                ],

                "students": set()
            }

        program_groups[program]["students"].add(
            reg_no
        )

    unmapped_students = (
        student_ids - mapped_students
    )

    if unmapped_students:

        unassigned = program_groups.setdefault(
            None,
            {
                "program_id": None,
                "degree_id": None,
                "degree_name": None,
                "specialization": "Unassigned",
                "students": set()
            }
        )

        unassigned["students"].update(
            unmapped_students
        )

    department_wise = []

    for group in program_groups.values():

        group_students = group["students"]

        group_placed = (
            group_students & placed_students
        )

        group_packages = [
            highest_packages[reg_no]
            for reg_no in group_placed
            if reg_no in highest_packages
        ]

        department_wise.append({

            "program_id": group["program_id"],

            "degree_id": group["degree_id"],

            "degree_name": group["degree_name"],

            "specialization": group["specialization"],

            "total_students": len(group_students),

            "placed_students": len(group_placed),

            "unplaced_students": (
                len(group_students) - len(group_placed)
            ),

            "placement_percentage": calculate_percentage(
                len(group_placed),
                len(group_students)
            ),

            **calculate_package_statistics(
                group_packages
            )
        })

    department_wise.sort(
        key=lambda item: item["total_students"],
        reverse=True
    )

    # ========================================
    # 11. MONTHLY PLACEMENTS
    # ========================================

    monthly_data = defaultdict(
        lambda: {
            "students": set(),
            "offers": 0
        }
    )

    for reg_no, ctc, placed_at in period_records:

        month = timezone.localtime(
            placed_at, IST
        ).strftime("%Y-%m")

        monthly_data[month]["students"].add(
            reg_no
        )

        monthly_data[month]["offers"] += 1

    monthly_placements = [
        {
            "month": month,

            "placed_students": len(
                record["students"]
            ),

            "confirmed_offers": record["offers"]
        }

        for month, record
        in sorted(monthly_data.items())
    ]

    # ========================================
    # 12. RECENT RECRUITMENT ACTIVITY
    # ========================================

    recent_records = (
        filter_dashboard_dates(
            applications,
            "updated_at",
            from_date,
            to_date
        )
        .select_related("job")
        .order_by("-updated_at")[:20]
    )

    recent_activity = []

    for application in recent_records:

        recent_activity.append({

            "application_id": application.application_id,

            "job_id": application.job_id,

            "company_name": application.job.company_name,

            "job_title": application.job.job_title,

            "reg_no": application.reg_no_id,

            "status": application.status,

            "current_round": application.current_round,

            "round_name": get_round_names(
                application.job
            ).get(application.current_round),

            "updated_at": application.updated_at
        })

    # ========================================
    # 13. VERIFICATION STATISTICS
    # ========================================

    verification_statistics = {

        "approved": verified_students,

        "unverified": (
            total_students - verified_students
        ),

        "pending": None,

        "rejected": None,

        "verification_percentage": calculate_percentage(
            verified_students,
            total_students
        )
    }

    # ========================================
    # TPO FINAL RESPONSE
    # ========================================

    return {

        "generated_at": now,

        "filters": {
            "batch": batch,
            "degree_id": degree_id,
            "program_id": program_id,
            "from_date": from_date,
            "to_date": to_date
        },

        "students": student_statistics,

        "recruitment": job_statistics,

        "applications": application_statistics,

        "packages": package_statistics,

        "verification": verification_statistics,

        "department_wise": department_wise,

        "monthly_placements": monthly_placements,

        "package_distribution": package_distribution,

        "multiple_offer_statistics": (
            multiple_offer_statistics
        ),

        "recent_recruitment_activity": recent_activity
    }


# ============================================
# STUDENT DASHBOARD UTILITIES
# ============================================

def get_profile_completion(biodata):

    required_fields = [
        "name",
        "personal_email",
        "phone_no",
        "date_of_birth",
        "gender",
        "program_id",
        "admission_year",
        "graduation_year",
        "cgpa",
        "active_backlogs",
        "total_backlogs",
        "lateral_entry",
        "education_gap_years"
    ]

    missing_fields = [
        field for field in required_fields
        if is_missing(biodata.get(field))
    ]

    total_fields = len(required_fields)

    completed_fields = (
        total_fields - len(missing_fields)
    )

    return {

        "percentage": calculate_percentage(
            completed_fields,
            total_fields
        ),

        "total_fields": total_fields,

        "completed_fields": completed_fields,

        "missing_fields": missing_fields
    }


# ============================================
# PENDING JOB APPLICATION UPDATES
# ============================================

def get_pending_application_updates(applications):

    pending_updates = []

    for application in applications:

        if application.status in (
            "REJECTED",
            "WITHDRAWN",
            "OFFER_DECLINED"
        ):
            continue

        job = application.job

        completed = set(
            application.completed_updates or []
        )

        for update in job.updates or []:

            update_id = update["update_id"]

            if update_id in completed:
                continue

            fields = update.get("fields", [])

            pending_updates.append({

                "job_id": job.job_id,

                "application_id": application.application_id,

                "company_name": job.company_name,

                "job_title": job.job_title,

                "update_id": update_id,

                "created_at": update.get("created_at"),

                "pending_fields_count": len(fields),

                "fields": [
                    {
                        "id": field["id"],
                        "label": field["label"],
                        "required": field.get(
                            "required", False
                        )
                    }

                    for field in fields
                ]
            })

    return pending_updates


# ============================================
# UPCOMING RECRUITMENT ROUNDS
# ============================================

def get_upcoming_rounds(applications):

    now = timezone.now()

    today = timezone.localdate(now, IST)

    upcoming = []

    for application in applications:

        if application.status != "SHORTLISTED":
            continue

        job = application.job

        current_round = next(
            (
                item
                for item in job.recruitment_timeline or []
                if item["round_id"] == application.current_round
            ),
            None
        )

        if not current_round:
            continue

        round_date = current_round.get("date")

        if not round_date:
            continue

        try:

            parsed_date = parse_date(round_date)

            if parsed_date is not None:

                if parsed_date < today:
                    continue

                sort_date = timezone.make_aware(
                    datetime.combine(
                        parsed_date, time.min
                    ),
                    IST
                )

            else:

                sort_date = parse_datetime(round_date)

                if sort_date is None:
                    continue

                if timezone.is_naive(sort_date):

                    sort_date = timezone.make_aware(
                        sort_date, IST
                    )

                if sort_date < now:
                    continue

        except (ValueError, TypeError):
            continue

        upcoming.append((
            sort_date,
            {
                "job_id": job.job_id,

                "application_id": application.application_id,

                "company_name": job.company_name,

                "job_title": job.job_title,

                "round_id": current_round["round_id"],

                "round_name": current_round["name"],

                "date": round_date,

                "details": current_round
            }
        ))

    upcoming.sort(key=lambda item: item[0])

    return [
        record for date, record in upcoming
    ]


# ============================================
# RECENT STUDENT RECRUITMENT ACTIVITY
# ============================================

def get_recent_student_activity(applications):

    activities = []

    for application in applications:

        job = application.job

        rounds = get_round_names(job)

        for history in application.status_history or []:

            timestamp = history.get("timestamp")

            if not timestamp:
                continue

            try:

                parsed = parse_datetime(timestamp)

                if parsed is None:
                    continue

                if timezone.is_naive(parsed):

                    parsed = timezone.make_aware(
                        parsed, IST
                    )

            except (ValueError, TypeError):
                continue

            round_id = history.get("round_id")

            activities.append({

                "job_id": job.job_id,

                "application_id": application.application_id,

                "company_name": job.company_name,

                "job_title": job.job_title,

                "status": history.get("status"),

                "round_id": round_id,

                "round_name": rounds.get(round_id),

                "timestamp": parsed
            })

    activities.sort(
        key=lambda item: item["timestamp"],
        reverse=True
    )

    return activities[:10]


# ============================================
# MAIN STUDENT DASHBOARD
# ============================================

@timezone.override(IST)
def get_student_dashboard(reg_no):

    now = timezone.now()

    # ========================================
    # 1. STUDENT BIODATA
    # ========================================

    student = Students.objects.get(
        reg_no=reg_no
    )

    biodata = get_student_biodata(reg_no)

    academic = (
        StudentAcademics.objects
        .select_related("program__degree")
        .filter(reg_no=reg_no)
        .first()
    )

    profile_completion = get_profile_completion(
        biodata
    )

    profile_verified = getattr(
        academic,
        "profile_verified",
        None
    )

    # ========================================
    # 2. ACADEMIC PERFORMANCE
    # ========================================

    semester_results = list(
        StudentSemesterResults.objects
        .filter(reg_no=reg_no)
        .order_by("semester")
        .values("semester", "sgpa")
    )

    academic_performance = {

        "cgpa": getattr(academic, "cgpa", None),

        "active_backlogs": getattr(
            academic, "active_backlogs", None
        ),

        "total_backlogs": getattr(
            academic, "total_backlogs", None
        ),

        "semesters_completed": sum(
            1 for result in semester_results
            if result["sgpa"] is not None
        ),

        "semester_results": semester_results
    }

    # ========================================
    # 3. VERIFICATION STATISTICS
    # ========================================

    qualifications = StudentQualifications.objects.filter(
        reg_no=reg_no
    )

    total_qualifications = qualifications.count()

    verified_qualifications = qualifications.filter(
        verified=True
    ).count()

    verification = {

        "profile_verified": profile_verified,

        "verified_at": getattr(
            academic, "verified_at", None
        ),

        "total_qualifications": total_qualifications,

        "verified_qualifications": verified_qualifications,

        "unverified_qualifications": (
            total_qualifications - verified_qualifications
        ),

        "pending_documents": None,

        "rejected_documents": None
    }

    # ========================================
    # 4. APPLICATION STATISTICS
    # ========================================

    applications = list(
        JobApplications.objects
        .filter(reg_no=reg_no)
        .select_related("job")
        .order_by("-applied_at")
    )

    applied_job_ids = {
        application.job_id
        for application in applications
    }

    application_statistics = (
        get_application_status_counts(applications)
    )

    application_statistics["total_applications"] = (
        len(applications)
    )

    application_statistics["active_applications"] = (
        application_statistics["applied"]
        + application_statistics["shortlisted"]
        + application_statistics["selected"]
    )

    # ========================================
    # 5. AVAILABLE AND ELIGIBLE JOBS
    # ========================================

    visible_jobs = JobPostings.objects.filter(
        status__in=[
            "PUBLISHED",
            "CLOSED",
            "COMPLETED"
        ]
    )

    open_jobs = list(
        visible_jobs.filter(
            status="PUBLISHED",
            opens_at__lte=now,
            closes_at__gt=now
        ).order_by("-created_at")
    )

    eligible_jobs = []

    already_applied_count = 0

    ineligible_count = 0

    for job in open_jobs:

        if job.job_id in applied_job_ids:

            already_applied_count += 1

            continue

        eligibility = check_eligibility(
            reg_no,
            job
        )

        if eligibility["is_eligible"]:

            eligible_jobs.append(
                dashboard_job_summary(job)
            )

        else:

            ineligible_count += 1

    job_statistics = {

        "total_visible_jobs": visible_jobs.count(),

        "total_open_jobs": len(open_jobs),

        "eligible_jobs": len(eligible_jobs),

        "ineligible_jobs": ineligible_count,

        "already_applied_open_jobs": (
            already_applied_count
        )
    }

    # ========================================
    # 6. RECOMMENDED JOBS
    # ========================================

    recommended_jobs = eligible_jobs[:10]

    # ========================================
    # 7. UPCOMING APPLICATION DEADLINES
    # ========================================

    upcoming_deadlines = []

    deadline_jobs = sorted(
        eligible_jobs,
        key=lambda item: item["closes_at"]
    )[:10]

    for job in deadline_jobs:

        remaining = job["closes_at"] - now

        upcoming_deadlines.append({

            **job,

            "seconds_remaining": max(
                0,
                int(remaining.total_seconds())
            )
        })

    # ========================================
    # 8. UPCOMING RECRUITMENT ROUNDS
    # ========================================

    upcoming_rounds = get_upcoming_rounds(
        applications
    )

    # ========================================
    # 9. PENDING APPLICATION UPDATES
    # ========================================

    pending_updates = get_pending_application_updates(
        applications
    )

    # ========================================
    # 10. EDITABLE APPLICATIONS
    # ========================================

    editable_applications = []

    for application in applications:

        if not application.edit_allowed:
            continue

        if application.status in (
            "REJECTED",
            "WITHDRAWN",
            "PLACED",
            "OFFER_DECLINED"
        ):
            continue

        editable_applications.append({

            "application_id": application.application_id,

            "job_id": application.job_id,

            "company_name": application.job.company_name,

            "job_title": application.job.job_title,

            "status": application.status
        })

    # ========================================
    # 11. PLACEMENT OFFERS
    # ========================================

    placements = list(
        StudentPlacements.objects
        .filter(reg_no=reg_no)
        .order_by("-placed_at")
        .values(
            "placement_id",
            "job_id",
            "ctc",
            "stipend",
            "placement_details",
            "placed_at"
        )
    )

    placement_job_ids = {
        placement["job_id"]
        for placement in placements
    }

    placement_jobs = JobPostings.objects.in_bulk(
        placement_job_ids
    )

    placement_offers = []

    for placement in placements:

        job = placement_jobs.get(
            placement["job_id"]
        )

        placement_offers.append({

            **placement,

            "company_name": (
                job.company_name if job else None
            ),

            "job_title": (
                job.job_title if job else None
            )
        })

    packages = [
        placement["ctc"]
        for placement in placements
        if placement["ctc"] is not None
        and placement["ctc"] > 0
    ]

    placement_statistics = {

        "is_placed": bool(placements),

        "placement_status": (
            "PLACED" if placements else "UNPLACED"
        ),

        "confirmed_offers": len(placements),

        **calculate_package_statistics(packages),

        "awaiting_placement_confirmation": (
            application_statistics["selected"]
        )
    }

    # ========================================
    # 12. PENDING STUDENT ACTIONS
    # ========================================

    pending_actions = []

    if profile_completion["missing_fields"]:

        pending_actions.append({

            "type": "INCOMPLETE_PROFILE",

            "title": "Complete your profile",

            "missing_fields": (
                profile_completion["missing_fields"]
            )
        })

    for update in pending_updates:

        pending_actions.append({

            "type": "APPLICATION_UPDATE",

            "title": "Additional information required",

            "job_id": update["job_id"],

            "application_id": update["application_id"],

            "update_id": update["update_id"],

            "company_name": update["company_name"],

            "pending_fields_count": (
                update["pending_fields_count"]
            )
        })

    for application in editable_applications:

        pending_actions.append({

            "type": "APPLICATION_EDIT_ALLOWED",

            "title": "Application editing permitted",

            "job_id": application["job_id"],

            "application_id": application[
                "application_id"
            ],

            "company_name": application["company_name"]
        })

    # ========================================
    # 13. RECENT ACTIVITY
    # ========================================

    recent_activity = get_recent_student_activity(
        applications
    )

    # ========================================
    # STUDENT FINAL RESPONSE
    # ========================================

    return {

        "generated_at": now,

        "student_overview": {

            "reg_no": student.reg_no,

            "name": student.name,

            "email": student.email,

            "degree_name": biodata.get("degree_name"),

            "program_id": biodata.get("program_id"),

            "specialization": biodata.get("specialization"),

            "graduation_year": biodata.get(
                "graduation_year"
            ),

            "cgpa": academic_performance["cgpa"],

            "profile_completion": (
                profile_completion["percentage"]
            ),

            "profile_verified": profile_verified,

            "placement_status": (
                placement_statistics["placement_status"]
            ),

            "highest_ctc": (
                placement_statistics["highest_ctc"]
            ),

            "eligible_jobs": len(eligible_jobs),

            "total_applications": len(applications),

            "active_applications": (
                application_statistics["active_applications"]
            ),

            "confirmed_offers": len(placements),

            "pending_updates_count": len(
                pending_updates
            ),

            "pending_actions_count": len(
                pending_actions
            )
        },

        "profile_completion": profile_completion,

        "verification": verification,

        "academic_performance": academic_performance,

        "job_statistics": job_statistics,

        "application_statistics": application_statistics,

        "placement_statistics": placement_statistics,

        "recommended_jobs": recommended_jobs,

        "upcoming_rounds": upcoming_rounds,

        "upcoming_deadlines": upcoming_deadlines,

        "pending_updates_count": len(pending_updates),

        "pending_updates": pending_updates,

        "editable_applications": editable_applications,

        "pending_actions_count": len(pending_actions),

        "pending_actions": pending_actions,

        "recent_activity": recent_activity,

        "placement_offers": placement_offers,

        "announcements": []
    }