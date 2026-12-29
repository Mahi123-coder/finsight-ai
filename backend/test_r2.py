
from app.services.r2_storage import get_r2_client
from app.config import settings

try:
    client = get_r2_client()

    response = client.list_objects_v2(
        Bucket=settings.R2_BUCKET_NAME,
        MaxKeys=5
    )

    print("SUCCESS: Cloudflare R2 connection works!")
    print("Bucket:", settings.R2_BUCKET_NAME)
    print("Objects:", response.get("KeyCount", 0))

except Exception as error:
    print("R2 CONNECTION FAILED")
    print(type(error).__name__, str(error))
