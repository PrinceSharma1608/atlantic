
import boto3
from botocore.config import Config
from django.conf import settings


s3 = boto3.client(
    "s3",
    endpoint_url=settings.B2_ENDPOINT,
    aws_access_key_id=settings.B2_KEY_ID,
    aws_secret_access_key=settings.B2_APPLICATION_KEY,
    region_name=settings.B2_REGION,
    config=Config(
        signature_version="s3v4",
        request_checksum_calculation="when_required",
        response_checksum_validation="when_required"
    )
)

BUCKET = settings.B2_BUCKET_NAME


def upload_file(file, file_key, content_type=None):

    file.seek(0)

    extra_args = {
        "ContentDisposition": "inline"
    }

    if content_type:
        extra_args["ContentType"] = content_type

    s3.upload_fileobj(
        file,
        BUCKET,
        file_key,
        ExtraArgs=extra_args
    )

    return file_key


def get_file_url(file_key, expiry=300):
    return s3.generate_presigned_url(
        "get_object",
        Params={
            "Bucket": BUCKET,
            "Key": file_key
        },
        ExpiresIn=expiry
    )


def delete_file(file_key):
    s3.delete_object(
        Bucket=BUCKET,
        Key=file_key
    )


def file_exists(file_key):
    from botocore.exceptions import ClientError

    try:
        s3.head_object(
            Bucket=BUCKET,
            Key=file_key
        )
        return True

    except ClientError as e:
        if e.response["Error"]["Code"] in (
            "404", "NoSuchKey", "NotFound"
        ):
            return False
        raise
