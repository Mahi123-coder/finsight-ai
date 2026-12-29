
import os
import re
import uuid
import shutil
import time
import tempfile
import fitz

from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    Form,
    Depends,
    HTTPException
)
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from sqlalchemy.orm import Session

from app.services.financial_insights import generate_financial_insights
from app.core.database import get_db
from app.models.document import FinancialDocument
from app.models.document_chunk import DocumentChunk
from app.models.financial_metric import FinancialMetric

from app.services.chunking import split_text_into_chunks
from app.services.financial_extractor import extract_financial_metrics
from app.vector_store import store_chunks
from app.services.r2_storage import upload_pdf, download_pdf, delete_pdf


router = APIRouter(
    prefix="/api/documents",
    tags=["Financial Documents"]
)

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# DETECT ACTUAL FISCAL YEAR FROM PDF
# --------------------------------------------------

def detect_fiscal_year(pdf_text: str) -> Optional[int]:

    text = re.sub(r"\s+", " ", pdf_text.lower())

    patterns = [
        r"fiscal\s+year\s+ended.{0,100}?\b(20\d{2})\b",
        r"for\s+the\s+fiscal\s+year\s+ended.{0,100}?\b(20\d{2})\b",
        r"year\s+ended.{0,100}?\b(20\d{2})\b",
        r"fiscal\s+year\s+ending.{0,100}?\b(20\d{2})\b"
    ]

    for pattern in patterns:
        match = re.search(pattern, text)

        if match:
            year = int(match.group(1))

            if 1990 <= year <= 2100:
                return year

    return None


# --------------------------------------------------
# 1. UPLOAD FINANCIAL DOCUMENT
# --------------------------------------------------


@router.post("/upload")
def upload_document(
    file: UploadFile = File(...),
    company_name: str = Form(...),
    fiscal_year: Optional[int] = Form(None),
    db: Session = Depends(get_db)
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    upload_started = time.perf_counter()

    unique_filename = f"{uuid.uuid4()}.pdf"
    file_path = UPLOAD_DIR / unique_filename
    object_key = f"documents/{unique_filename}"
    r2_uploaded = False

    # Process embeddings in small batches to control RAM.
    BATCH_SIZE = 16

    try:
        # -----------------------------------------
        # 1. SAVE PDF
        # -----------------------------------------

        stage_started = time.perf_counter()

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        print(
            f"[UPLOAD] File saved temporarily in "
            f"{time.perf_counter() - stage_started:.2f}s",
            flush=True
        )

        # Store the original PDF in private Cloudflare R2.
        upload_pdf(str(file_path), object_key)
        r2_uploaded = True
        print(f"[UPLOAD] PDF stored in R2: {object_key}", flush=True)

        # -----------------------------------------
        # 2. EXTRACT PDF TEXT
        # -----------------------------------------

        extraction_started = time.perf_counter()

        page_texts = []
        page_count = 0

        with fitz.open(file_path) as pdf_document:
            page_count = len(pdf_document)

            for page_number, page in enumerate(pdf_document, start=1):
                page_text = page.get_text()
                page_texts.append(page_text)

        extracted_text = "\n".join(page_texts)

        del page_texts
        extraction_time = time.perf_counter() - extraction_started

        print(
            f"[UPLOAD] Extracted {page_count} pages "
            f"in {extraction_time:.2f}s",
            flush=True
        )

        # -----------------------------------------
        # 3. DETECT FISCAL YEAR
        # -----------------------------------------

        detected_year = detect_fiscal_year(extracted_text)

        actual_fiscal_year = (
            detected_year
            if detected_year is not None
            else fiscal_year
        )

        print("\n========== DOCUMENT UPLOAD ==========")
        print("Company:", company_name)
        print("Frontend fiscal year:", fiscal_year)
        print("Detected fiscal year:", detected_year)
        print("Final fiscal year:", actual_fiscal_year)
        print("Pages:", page_count)
        print("=====================================\n")

        # -----------------------------------------
        # 4. CREATE DATABASE DOCUMENT RECORD
        # -----------------------------------------

        new_document = FinancialDocument(
            filename=file.filename,
            company_name=company_name,
            fiscal_year=actual_fiscal_year,
            file_path=object_key,
            extracted_text=extracted_text,
            page_count=page_count,
            status="processed" if extracted_text.strip() else "uploaded"
        )

        db.add(new_document)
        db.flush()

        document_id = new_document.id

        print(
            f"[UPLOAD] Document database record created: {document_id}",
            flush=True
        )

        # -----------------------------------------
        # 5. PROCESS PDF IN SMALL BATCHES
        # -----------------------------------------

        total_chunks = 0
        total_batches = 0

        chunk_batch = []

        chunk_started = time.perf_counter()

        def process_batch(batch):

            nonlocal total_chunks, total_batches

            if not batch:
                return

            # Save chunks in PostgreSQL.
            database_chunks = [
                DocumentChunk(
                    document_id=document_id,
                    chunk_index=chunk["chunk_index"],
                    page_number=chunk["page_number"],
                    text=chunk["text"]
                )
                for chunk in batch
            ]

            db.add_all(database_chunks)
            db.flush()

            # Generate embeddings and save vectors to Qdrant.
            store_chunks(
                chunks=batch,
                document_id=document_id
            )

            total_chunks += len(batch)
            total_batches += 1

            print(
                f"[UPLOAD] Batch {total_batches} completed. "
                f"Chunks processed: {total_chunks}",
                flush=True
            )

        # Reopen PDF instead of retaining all chunks in memory.
        with fitz.open(file_path) as pdf_document:

            for page_number, page in enumerate(
                pdf_document,
                start=1
            ):

                page_text = page.get_text()

                page_chunks = split_text_into_chunks(
                    text=page_text,
                    page_number=page_number
                )

                del page_text

                for chunk in page_chunks:

                    chunk_batch.append(chunk)

                    if len(chunk_batch) >= BATCH_SIZE:

                        process_batch(chunk_batch)

                        chunk_batch = []

                del page_chunks

        # Process remaining chunks.
        if chunk_batch:
            process_batch(chunk_batch)
            chunk_batch = []

        chunk_processing_time = (
            time.perf_counter() - chunk_started
        )

        print(
            f"[UPLOAD] Total chunks: {total_chunks}",
            flush=True
        )

        print(
            f"[UPLOAD] Total batches: {total_batches}",
            flush=True
        )

        print(
            f"[UPLOAD] Chunk processing time: "
            f"{chunk_processing_time:.2f}s",
            flush=True
        )

        # -----------------------------------------
        # 6. COMMIT DATABASE TRANSACTION
        # -----------------------------------------

        commit_started = time.perf_counter()

        db.commit()
        db.refresh(new_document)

        commit_time = time.perf_counter() - commit_started

        total_upload_time = (
            time.perf_counter() - upload_started
        )

        print(
            f"[UPLOAD] Database commit: {commit_time:.2f}s",
            flush=True
        )

        print(
            f"[UPLOAD] TOTAL TIME: {total_upload_time:.2f}s",
            flush=True
        )

        # -----------------------------------------
        # 7. RETURN RESPONSE
        # -----------------------------------------

        return {
            "message": "Financial document uploaded successfully!",
            "document_id": new_document.id,
            "filename": new_document.filename,
            "company_name": new_document.company_name,
            "fiscal_year": new_document.fiscal_year,
            "detected_fiscal_year": detected_year,
            "page_count": new_document.page_count,
            "extracted_characters": len(extracted_text),
            "total_chunks": total_chunks,
            "qdrant_indexed_chunks": total_chunks,
            "total_batches": total_batches,
            "status": new_document.status
        }

    except Exception as e:

        db.rollback()

        print(
            f"[UPLOAD ERROR] {str(e)}",
            flush=True
        )

        if r2_uploaded:
            try:
                delete_pdf(object_key)
            except Exception as cleanup_error:
                print(f"[UPLOAD CLEANUP ERROR] {cleanup_error}", flush=True)

        if file_path.exists():
            os.remove(file_path)

        raise HTTPException(
            status_code=500,
            detail=f"Upload failed: {str(e)}"
        )

    finally:
        file.file.close()
        if file_path.exists():
            os.remove(file_path)

# --------------------------------------------------
# 2. GET ALL UPLOADED DOCUMENTS
# --------------------------------------------------

@router.get("/")
def get_documents(db: Session = Depends(get_db)):

    documents = (
        db.query(FinancialDocument)
        .order_by(FinancialDocument.created_at.desc())
        .all()
    )

    return [
        {
            "id": document.id,
            "filename": document.filename,
            "company_name": document.company_name,
            "fiscal_year": document.fiscal_year,
            "page_count": document.page_count,
            "status": document.status,
            "created_at": document.created_at
        }
        for document in documents
    ]


# --------------------------------------------------
# 3. EXTRACT FINANCIAL METRICS USING GEMINI
# --------------------------------------------------

@router.post("/{document_id}/extract-metrics")
def extract_document_metrics(
    document_id: int,
    db: Session = Depends(get_db)
):

    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Financial document not found."
        )

    try:

        pages = []

        # Download the private R2 object to a temporary file for PyMuPDF.
        with tempfile.TemporaryDirectory() as temp_dir:
            pdf_path = Path(temp_dir) / "document.pdf"
            download_pdf(document.file_path, str(pdf_path))

            with fitz.open(pdf_path) as pdf_document:
                for page_number, page in enumerate(pdf_document, start=1):
                    pages.append({
                        "page_number": page_number,
                        "text": page.get_text()
                    })

        # Recheck the actual PDF year before extraction.

        full_pdf_text = "\n".join(
            page["text"] for page in pages
        )

        detected_year = detect_fiscal_year(full_pdf_text)

        if detected_year is not None:
            document.fiscal_year = detected_year
            db.commit()

        actual_fiscal_year = document.fiscal_year

        print("\n========== EXTRACTION DETAILS ==========")
        print("Document ID:", document_id)
        print("Company:", document.company_name)
        print("Detected fiscal year:", detected_year)
        print("Fiscal year used:", actual_fiscal_year)
        print("Total PDF pages:", len(pages))
        print("========================================\n")

        result = extract_financial_metrics(
            pages=pages,
            company_name=document.company_name,
            fiscal_year=actual_fiscal_year
        )

        print("\n========== GEMINI RAW RESULT ==========")
        print(result)
        print("=======================================\n")

        metrics = result.get("metrics", {})
        valid_metrics = []

        for metric_name, metric_data in metrics.items():

            if not isinstance(metric_data, dict):
                continue

            value = metric_data.get("value")

            if isinstance(value, bool) or value is None:
                continue

            try:

                if isinstance(value, str):
                    value = value.replace(",", "").strip()

                numeric_value = float(value)

            except (ValueError, TypeError):
                continue

            if not (
                float("-inf") < numeric_value < float("inf")
            ):
                continue

            page_number = metric_data.get("page_number")

            if isinstance(page_number, bool):
                page_number = None

            try:
                page_number = (
                    int(page_number)
                    if page_number is not None
                    else None
                )
            except (ValueError, TypeError):
                page_number = None

            if page_number is not None:

                if page_number < 1 or page_number > len(pages):
                    page_number = None

            valid_metrics.append({
                "metric_name": metric_name,
                "value": numeric_value,
                "currency": metric_data.get("currency"),
                "unit": metric_data.get("unit"),
                "period": metric_data.get("period"),
                "source_text": metric_data.get("source_text"),
                "page_number": page_number
            })

        # Preserve previous metrics if extraction fails.

        if not valid_metrics:

            raise HTTPException(
                status_code=422,
                detail=(
                    "Gemini did not find sufficiently supported financial "
                    "figures in the selected pages. No existing metrics "
                    "were changed."
                )
            )

        # Merge newly extracted metrics with existing metrics.
        # Update matching metrics and insert new ones.
        # Metrics not returned by Gemini are preserved.

        for metric in valid_metrics:

            existing_metric = (
                db.query(FinancialMetric)
                .filter(
                    FinancialMetric.document_id == document_id,
                    FinancialMetric.metric_name == metric["metric_name"]
                )
                .first()
            )

            if existing_metric:
                existing_metric.value = metric["value"]
                existing_metric.currency = metric["currency"]
                existing_metric.unit = metric["unit"]
                existing_metric.period = metric["period"]
                existing_metric.source_text = metric["source_text"]
                existing_metric.page_number = metric["page_number"]

            else:
                new_metric = FinancialMetric(
                    document_id=document_id,
                    metric_name=metric["metric_name"],
                    value=metric["value"],
                    currency=metric["currency"],
                    unit=metric["unit"],
                    period=metric["period"],
                    source_text=metric["source_text"],
                    page_number=metric["page_number"]
                )

                db.add(new_metric)

        db.commit()

        total_metrics_available = (
            db.query(FinancialMetric)
            .filter(FinancialMetric.document_id == document_id)
            .count()
        )

        return {
            "message": "Financial metrics extracted successfully!",
            "document_id": document_id,
            "company_name": document.company_name,
            "fiscal_year": actual_fiscal_year,
            "total_metrics_saved": len(valid_metrics),
            "total_metrics_available": total_metrics_available,
            "metrics": valid_metrics
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Financial metric extraction failed: {str(e)}"
        )


# --------------------------------------------------
# 4. GET SAVED FINANCIAL METRICS
# --------------------------------------------------

@router.get("/{document_id}/metrics")
def get_document_metrics(
    document_id: int,
    db: Session = Depends(get_db)
):

    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Financial document not found."
        )

    metrics = (
        db.query(FinancialMetric)
        .filter(FinancialMetric.document_id == document_id)
        .all()
    )

    return {
        "document_id": document_id,
        "company_name": document.company_name,
        "fiscal_year": document.fiscal_year,
        "total_metrics": len(metrics),
        "metrics": [
            {
                "metric_name": metric.metric_name,
                "value": float(metric.value),
                "currency": metric.currency,
                "unit": metric.unit,
                "period": metric.period,
                "source_text": metric.source_text,
                "page_number": metric.page_number
            }
            for metric in metrics
        ]
    }


# --------------------------------------------------
# 5. VIEW ORIGINAL FINANCIAL PDF
# --------------------------------------------------

@router.get("/{document_id}/pdf")
def view_document_pdf(
    document_id: int,
    db: Session = Depends(get_db)
):

    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Financial document not found."
        )

    # FileResponse needs a local file. Download it from private R2 and
    # remove the temporary copy after the response has been sent.
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".pdf")
    temp_path = Path(temp_file.name)
    temp_file.close()

    try:
        download_pdf(document.file_path, str(temp_path))

        return FileResponse(
            path=str(temp_path),
            media_type="application/pdf",
            headers={"Content-Disposition": "inline"},
            background=BackgroundTask(os.remove, str(temp_path)),
        )
    except Exception as error:
        if temp_path.exists():
            os.remove(temp_path)
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve PDF from storage: {str(error)}",
        )


# --------------------------------------------------
# 6. GENERATE AI FINANCIAL INSIGHTS
# --------------------------------------------------

@router.post("/{document_id}/generate-insights")
def generate_document_insights(
    document_id: int,
    db: Session = Depends(get_db)
):

    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Financial document not found."
        )

    metrics = (
        db.query(FinancialMetric)
        .filter(FinancialMetric.document_id == document_id)
        .all()
    )

    if not metrics:
        raise HTTPException(
            status_code=400,
            detail="Extract financial metrics before generating insights."
        )

    try:

        result = generate_financial_insights(
            company_name=document.company_name,
            fiscal_year=document.fiscal_year,
            metrics=metrics
        )

        return {
            "document_id": document_id,
            **result
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=f"Financial insight generation failed: {str(e)}"
        )
