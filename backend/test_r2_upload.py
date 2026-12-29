
import tempfile
from pathlib import Path

from app.services.r2_storage import upload_pdf, download_pdf, delete_pdf

object_key = "test/connection-test.pdf"

try:
    with tempfile.TemporaryDirectory() as temp_dir:
        original = Path(temp_dir) / "original.pdf"
        downloaded = Path(temp_dir) / "downloaded.pdf"

        # Small test file (not a real financial document)
        original.write_bytes(b"%PDF-1.4\n% R2 connection test\n%%EOF")

        upload_pdf(str(original), object_key)
        print("UPLOAD SUCCESS")

        download_pdf(object_key, str(downloaded))
        print("DOWNLOAD SUCCESS")

        if original.read_bytes() == downloaded.read_bytes():
            print("FILE CONTENT MATCHES")
        else:
            print("FILE CONTENT DOES NOT MATCH")

        delete_pdf(object_key)
        print("TEST FILE DELETED")

except Exception as error:
    print("R2 TEST FAILED:", type(error).__name__, str(error))
