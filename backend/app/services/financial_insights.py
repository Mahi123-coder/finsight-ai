
from google import genai

from app.config import settings


client = genai.Client(api_key=settings.GEMINI_API_KEY)


def generate_financial_insights(
    company_name: str,
    fiscal_year: int,
    metrics: list
):
    if not metrics:
        raise ValueError("No extracted financial metrics available.")

    metric_context = []

    for metric in metrics:
        metric_context.append({
            "metric_name": metric.metric_name,
            "value": float(metric.value),
            "currency": metric.currency,
            "unit": metric.unit,
            "period": metric.period,
            "source_text": metric.source_text,
            "page_number": metric.page_number
        })

    prompt = f"""
You are FinSight AI, a professional financial research assistant.

Analyze the following verified financial metrics.

Company: {company_name}
Fiscal Year: {fiscal_year}

EXTRACTED FINANCIAL METRICS:
{metric_context}

Your tasks:

1. Write a concise executive summary.
2. Identify important financial strengths.
3. Identify potential weaknesses or concerns.
4. Explain important financial ratios where sufficient
   data is available.
5. Identify trends only when comparable historical data
   is actually provided.
6. Explain the business significance of the figures.

STRICT RULES:
- Use only the supplied financial metrics.
- Never invent financial figures or historical trends.
- Distinguish reported figures from calculated ratios.
- Do not claim that a metric is improving or declining
  without comparable historical data.
- Mention missing information when relevant.
- Include source PDF page numbers wherever available.
- This is financial document analysis, not investment advice.

Return a clear, professional response with these sections:
Executive Summary
Financial Strengths
Potential Concerns
Key Financial Ratios
Overall Assessment
"""

    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt
    )

    return {
        "company_name": company_name,
        "fiscal_year": fiscal_year,
        "total_metrics_analyzed": len(metrics),
        "insights": response.text
    }
