
import boto3
from botocore.config import Config
from app.config import settings


def get_r2_client():
    required = [
        settings.R2_ACCOUNT_ID,
        settings.R2_ACCESS_KEY_ID,
        settings.R2_SECRET_ACCESS_KEY,
        settings.R2_ENDPOINT_URL,
        settings.R2_BUCKET_NAME,
    ]

    if not all(required):
        raise RuntimeError("Cloudflare R2 configuration is incomplete.")

    return boto3.client(
        "s3",
        endpoint_url=settings.R2_ENDPOINT_URL,
        aws_access_key_id=settings.R2_ACCESS_KEY_ID,
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


def upload_pdf(local_path: str, object_key: str):
    client = get_r2_client()

    client.upload_file(
        local_path,
        settings.R2_BUCKET_NAME,
        object_key,
        ExtraArgs={"ContentType": "application/pdf"},
    )


def download_pdf(object_key: str, destination_path: str):
    client = get_r2_client()

    client.download_file(
        settings.R2_BUCKET_NAME,
        object_key,
        destination_path,
    )


def delete_pdf(object_key: str):
    client = get_r2_client()

    client.delete_object(
        Bucket=settings.R2_BUCKET_NAME,
        Key=object_key,
    )
