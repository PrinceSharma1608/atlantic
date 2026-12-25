
import logging
from uuid import uuid4

from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import (
    ValidationError,
    PermissionDenied,
    NotFound,
    APIException
)

from database.models import (
    Students,
    Files,
    StudentResumes,
    QualificationDocuments
)

from utils import storage


logger = logging.getLogger(__name__)

MAX_FILE_SIZE = 5 * 1024 * 1024
URL_EXPIRY = 300


class StorageUnavailable(APIException):
    status_code = 503
    default_detail = "Storage service unavailable"


class FileInUse(APIException):
    status_code = 409
    default_detail = "File is linked to an existing record"


# -----------------------------------------
# IDENTIFY AUTHENTICATED USER
# -----------------------------------------

def get_owner(request, lock=False):

    if not request.user.is_authenticated or not request.auth:
        raise PermissionDenied("Authentication required")

    role = request.auth.get("role")
    user_id = str(request.auth.get("user_id", ""))

    if not user_id.isascii() or not user_id.isdigit():
        raise PermissionDenied("Invalid user identity")

    if role == "student":

        if len(user_id) != 10:
            raise PermissionDenied("Invalid registration number")

        model = Students
        field = "uploaded_by_student"

        queryset = model.objects.filter(
            reg_no=user_id,
            is_active=True
        )

    elif role == "tpo":

        field = "uploaded_by_tpo"

        model = Files._meta.get_field(field).remote_field.model

        if len(user_id) > 19 or not 0 < int(user_id) <= 9223372036854775807:
            raise PermissionDenied("Invalid TPO identity")

        queryset = model.objects.filter(pk=int(user_id))

    else:

        raise PermissionDenied("Invalid role")

    if lock:
        queryset = queryset.select_for_update()

    owner = queryset.first()

    if owner is None:
        raise NotFound("User not found")

    return role, field, owner


# -----------------------------------------
# FILE VALIDATION
# -----------------------------------------

def validate_file(file):

    if file is None:
        raise ValidationError({"file": "File is required"})

    if file.size == 0:
        raise ValidationError({"file": "Empty file"})

    if file.size > MAX_FILE_SIZE:
        raise ValidationError({
            "file": "Maximum file size is 5 MB"
        })

    header = file.read(16)
    file.seek(0)

    if header.startswith(b"%PDF-"):
        return "application/pdf", ".pdf"

    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg", ".jpg"

    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png", ".png"

    raise ValidationError({
        "file": "Unsupported file type"
    })


# -----------------------------------------
# VALIDATE FILE ID
# -----------------------------------------

def validate_file_id(file_id):

    value = str(file_id)

    if (
        not value.isascii()
        or not value.isdigit()
        or len(value) > 19
    ):
        raise ValidationError({"file_id": "Invalid file ID"})

    file_id = int(value)

    if not 0 < file_id <= 9223372036854775807:
        raise ValidationError({"file_id": "Invalid file ID"})

    return file_id


# -----------------------------------------
# FILE METADATA
# -----------------------------------------

def file_metadata(document):

    return {
        "file_id": document.file_id,
        "file_name": document.file_name,
        "file_type": document.file_type,
        "file_size": document.file_size,
        "uploaded_at": document.uploaded_at
    }


# -----------------------------------------
# STORAGE CLEANUP
# -----------------------------------------

def cleanup_file(file_key):

    try:
        storage.delete_file(file_key)

    except Exception:
        logger.exception(
            "Storage cleanup failed for %s",
            file_key
        )


# -----------------------------------------
# UPLOAD FILE
# -----------------------------------------

def upload_file(request, file):

    role, _, _ = get_owner(request)

    content_type, extension = validate_file(file)

    file_key = f"{role}/{uuid4().hex}{extension}"

    try:

        storage.upload_file(
            file,
            file_key,
            content_type
        )

    except Exception as exc:

        cleanup_file(file_key)

        raise StorageUnavailable(
            "File upload failed"
        ) from exc

    try:

        with transaction.atomic():

            _, field, owner = get_owner(request, lock=True)

            document = Files.objects.create(
                file_ref=file_key,
                file_name=file.name,
                file_type=content_type,
                file_size=file.size,
                uploaded_at=timezone.now(),
                **{field: owner}
            )

    except Exception:

        cleanup_file(file_key)

        raise

    return file_metadata(document)


# -----------------------------------------
# VIEW FILE
# -----------------------------------------

def view_file(request, file_id):

    _, field, owner = get_owner(request)

    file_id = validate_file_id(file_id)

    document = Files.objects.filter(
        file_id=file_id,
        **{field: owner}
    ).first()

    if document is None:
        raise NotFound("File not found")

    return _view_document(document)


def view_qualification_evidence(reg_no, qualification_id, file_id):
    link = QualificationDocuments.objects.select_related("file").filter(
        qualification_id=validate_file_id(qualification_id),
        qualification__reg_no_id=reg_no,
        qualification__reg_no__is_active=True,
        file_id=validate_file_id(file_id),
        file__uploaded_by_student_id=reg_no,
    ).first()
    if link is None:
        raise NotFound("Qualification document not found")
    result = _view_document(link.file)
    return {"url": result["url"], "expires_in": result["expires_in"]}


def _view_document(document):
    try:

        if not storage.file_exists(document.file_ref):
            raise NotFound("File unavailable in storage")

        url = storage.get_file_url(
            document.file_ref,
            expiry=URL_EXPIRY
        )

    except NotFound:
        raise

    except Exception as exc:

        raise StorageUnavailable() from exc

    return {
        **file_metadata(document),
        "url": url,
        "expires_in": URL_EXPIRY
    }


# -----------------------------------------
# DELETE FILE
# -----------------------------------------

def delete_file(request, file_id):

    file_id = validate_file_id(file_id)

    with transaction.atomic():

        _, field, owner = get_owner(request, lock=True)

        document = Files.objects.select_for_update().filter(
            file_id=file_id,
            **{field: owner}
        ).first()

        if document is None:
            raise NotFound("File not found")

        if StudentResumes.objects.filter(
            file_id=file_id
        ).exists():
            raise FileInUse("File is linked to a resume")

        if QualificationDocuments.objects.filter(
            file_id=file_id
        ).exists():
            raise FileInUse("File is linked to a qualification")

        file_key = document.file_ref

        document.delete()

        transaction.on_commit(
            lambda: cleanup_file(file_key)
        )

    return {
        "message": "File record deleted",
        "file_id": file_id
    }


# -----------------------------------------
# LIST USER'S FILES
# -----------------------------------------

def list_files(request):

    _, field, owner = get_owner(request)

    documents = Files.objects.filter(
        **{field: owner}
    ).order_by("-uploaded_at")

    return [
        file_metadata(document)
        for document in documents
    ]
