
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.document import FinancialDocument
from app.models.financial_metric import FinancialMetric
from app.services.comparison_insights import generate_comparison_insights
router = APIRouter(
    prefix="/api/comparison",
    tags=["Company Comparison"]
)


class ComparisonRequest(BaseModel):
    left_document_id: int = Field(..., gt=0)
    right_document_id: int = Field(..., gt=0)


METRIC_ALIASES = {
    "revenue": {"revenue", "total revenue", "total net sales", "net sales"},
    "net_income": {"net income", "net profit", "profit after tax"},
    "operating_expenses": {"operating expenses", "total operating expenses"},
    "total_assets": {"total assets", "assets"},
    "total_liabilities": {"total liabilities", "liabilities"},
    "total_equity": {
        "total equity",
        "shareholders equity",
        "total shareholders equity"
    },
    "operating_cash_flow": {
        "operating cash flow",
        "cash flow from operating activities"
    },
}


def _normalise_metric_name(name: str):
    cleaned = " ".join(
        name.lower().replace("_", " ").replace("-", " ").split()
    )

    for canonical, aliases in METRIC_ALIASES.items():
        if cleaned in aliases:
            return canonical

    return None


def _normalise_currency_code(currency):
    if not currency:
        return None

    cleaned = str(currency).strip().upper()

    aliases = {
        "US DOLLAR": "USD",
        "US DOLLARS": "USD",
        "U.S. DOLLAR": "USD",
        "U.S. DOLLARS": "USD",
        "USD": "USD",
        "DOLLAR": "USD",
        "DOLLARS": "USD",
        "€": "EUR",
        "EURO": "EUR",
        "EUROS": "EUR",
        "£": "GBP",
        "POUND": "GBP",
        "POUNDS": "GBP",
        "₹": "INR",
        "INR": "INR",
        "RUPEE": "INR",
        "RUPEES": "INR",
        "$": "$",
    }

    return aliases.get(cleaned, cleaned)


def _resolve_document_currency(metrics):
    """
    Infer a currency symbol only when the same document contains
    an explicit, unambiguous currency code.
    """
    explicit_currencies = set()

    for metric in metrics.values():
        currency = _normalise_currency_code(metric.get("currency"))

        if currency and currency != "$":
            explicit_currencies.add(currency)

    if len(explicit_currencies) == 1:
        return next(iter(explicit_currencies))

    return None


def _document_payload(db: Session, document_id: int):
    document = (
        db.query(FinancialDocument)
        .filter(FinancialDocument.id == document_id)
        .first()
    )

    if not document:
        raise HTTPException(
            status_code=404,
            detail=f"Document {document_id} was not found."
        )

    rows = (
        db.query(FinancialMetric)
        .filter(FinancialMetric.document_id == document_id)
        .all()
    )

    metrics = {}

    for row in rows:
        canonical = _normalise_metric_name(row.metric_name)

        if not canonical or row.value is None:
            continue

        metrics[canonical] = {
            "value": float(row.value),
            "currency": row.currency,
            "unit": row.unit,
            "period": row.period,
            "source_text": row.source_text,
            "page_number": row.page_number,
            "reported_name": row.metric_name,
        }

    document_currency = _resolve_document_currency(metrics)

    for metric in metrics.values():
        currency = _normalise_currency_code(metric.get("currency"))

        if currency == "$" and document_currency:
            metric["currency"] = document_currency
        else:
            metric["currency"] = currency

    return {
        "document": {
            "id": document.id,
            "company_name": document.company_name,
            "filename": document.filename,
            "fiscal_year": document.fiscal_year,
        },
        "metrics": metrics,
    }


def _ratio(numerator, denominator):
    if numerator is None or denominator in (None, 0):
        return None

    return round((numerator / denominator) * 100, 2)


@router.post("/compare")
def compare_companies(
    request: ComparisonRequest,
    db: Session = Depends(get_db)
):
    if request.left_document_id == request.right_document_id:
        raise HTTPException(
            status_code=400,
            detail="Choose two different documents."
        )

    left = _document_payload(db, request.left_document_id)
    right = _document_payload(db, request.right_document_id)

    comparisons = []
    warnings = []

    metric_labels = {
        "revenue": "Revenue",
        "net_income": "Net income",
        "operating_expenses": "Operating expenses",
        "total_assets": "Total assets",
        "total_liabilities": "Total liabilities",
        "total_equity": "Total shareholders' equity",
        "operating_cash_flow": "Operating cash flow",
    }

    for key, label in metric_labels.items():
        a = left["metrics"].get(key)
        b = right["metrics"].get(key)

        if not a or not b:
            continue

        same_currency = (
            (a.get("currency") or "").strip().upper()
            == (b.get("currency") or "").strip().upper()
        )

        same_unit = (
            (a.get("unit") or "").strip().lower()
            == (b.get("unit") or "").strip().lower()
        )

        item = {
            "key": key,
            "label": label,
            "left_value": a["value"],
            "right_value": b["value"],
            "left_currency": a.get("currency"),
            "right_currency": b.get("currency"),
            "left_unit": a.get("unit"),
            "right_unit": b.get("unit"),
            "comparable": same_currency and same_unit,
            "left_page": a.get("page_number"),
            "right_page": b.get("page_number"),
        }

        if item["comparable"]:
            item["difference"] = round(
                a["value"] - b["value"], 2
            )

            item["percentage_difference"] = (
                round(
                    ((a["value"] - b["value"]) / abs(b["value"])) * 100,
                    2
                )
                if b["value"] != 0 else None
            )
        else:
            item["difference"] = None
            item["percentage_difference"] = None

            warnings.append(
                f"{label} is shown for both companies, but currencies "
                "or units differ; direct comparison is disabled."
            )

        comparisons.append(item)

    left_revenue = left["metrics"].get("revenue", {}).get("value")
    left_income = left["metrics"].get("net_income", {}).get("value")

    right_revenue = right["metrics"].get("revenue", {}).get("value")
    right_income = right["metrics"].get("net_income", {}).get("value")

    ratios = {
        "left_net_profit_margin": _ratio(
            left_income, left_revenue
        ),
        "right_net_profit_margin": _ratio(
            right_income, right_revenue
        ),
    }

    if not comparisons:
        warnings.append(
            "No matching financial metrics were found. Extract metrics "
            "for both documents or upload reports with overlapping metric names."
        )

    left_year = left["document"].get("fiscal_year")
    right_year = right["document"].get("fiscal_year")

    if left_year and right_year and left_year != right_year:
        warnings.append(
            "The selected reports cover different fiscal years. "
            "Interpret the comparison with that difference in mind."
        )

    return {
        "left": left["document"],
        "right": right["document"],
        "comparisons": comparisons,
        "ratios": ratios,
        "warnings": warnings,
        "message": (
            "Comparison generated from saved extracted metrics. "
            "Missing or non-comparable values are not estimated."
        )
    }
@router.post("/insights")
def generate_company_comparison_insights(
    request: ComparisonRequest,
    db: Session = Depends(get_db)
):
    comparison = compare_companies(request, db)

    if not any(
        item["comparable"]
        for item in comparison["comparisons"]
    ):
        raise HTTPException(
            status_code=400,
            detail="At least one comparable financial metric is required."
        )

    try:
        insights = generate_comparison_insights(comparison)

        return {
            "left": comparison["left"],
            "right": comparison["right"],
            "insights": insights,
            "metrics_analyzed": sum(
                1 for item in comparison["comparisons"]
                if item["comparable"]
            ),
            "warnings": comparison["warnings"],
        }

    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Comparative insight generation failed: {str(e)}"
        )


    