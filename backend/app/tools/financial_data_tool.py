
from sqlalchemy.orm import Session

from app.models.document import FinancialDocument
from app.models.financial_metric import FinancialMetric


def get_financial_data(
    db: Session,
    document_id: int
) -> dict:
    """
    Retrieve a document and its extracted financial metrics
    from PostgreSQL.
    """

    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        return {
            "success": False,
            "error": f"Document {document_id} not found.",
            "metrics": []
        }

    metrics = (
        db.query(FinancialMetric)
        .filter(FinancialMetric.document_id == document_id)
        .all()
    )

    metric_data = [
        {
            "metric_name": metric.metric_name,
            "value": float(metric.value),
            "currency": metric.currency,
            "unit": metric.unit,
            "period": metric.period,
            "page_number": metric.page_number
        }
        for metric in metrics
    ]

    return {
        "success": True,
        "document_id": document.id,
        "company_name": document.company_name,
        "fiscal_year": document.fiscal_year,
        "metrics": metric_data
    }
