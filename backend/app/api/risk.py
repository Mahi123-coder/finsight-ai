
import tempfile
from pathlib import Path

import fitz
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.document import FinancialDocument
from app.models.financial_metric import FinancialMetric
from app.services.risk_analyzer import analyze_financial_risks
from app.services.r2_storage import download_pdf


router = APIRouter(
    prefix="/api/risk",
    tags=["Financial Risk Analysis"],
)


@router.post("/{document_id}/analyze")
def analyze_document_risks(
    document_id: int,
    db: Session = Depends(get_db),
):
    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Financial document not found.",
        )

    saved_metrics = (
        db.query(FinancialMetric)
        .filter(FinancialMetric.document_id == document_id)
        .all()
    )

    metrics_context = [
        {
            "metric_name": metric.metric_name,
            "value": float(metric.value),
            "currency": metric.currency,
            "unit": metric.unit,
            "period": metric.period,
            "page_number": metric.page_number,
            "source_text": metric.source_text,
        }
        for metric in saved_metrics
    ]

    try:
        with tempfile.TemporaryDirectory() as temp_dir:
            pdf_path = Path(temp_dir) / "document.pdf"

            download_pdf(
                object_key=document.file_path,
                destination_path=str(pdf_path),
            )

            pages = []

            with fitz.open(pdf_path) as pdf_document:
                for page_number, page in enumerate(
                    pdf_document,
                    start=1,
                ):
                    pages.append({
                        "page_number": page_number,
                        "text": page.get_text(),
                    })

            result = analyze_financial_risks(
                pages=pages,
                company_name=document.company_name,
                fiscal_year=document.fiscal_year,
                metrics=metrics_context,
            )

        return {
            "document_id": document.id,
            "filename": document.filename,
            **result,
        }

    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail=str(error),
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Financial risk analysis failed: {str(error)}",
        )
