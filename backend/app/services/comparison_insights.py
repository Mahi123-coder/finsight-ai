
import json
import time

from google import genai
from app.config import settings


client = genai.Client(api_key=settings.GEMINI_API_KEY)


def generate_comparison_insights(comparison: dict) -> str:
    """
    Generate evidence-grounded comparative financial insights.
    Uses only comparable metrics returned by the comparison API.
    Retries temporary Gemini availability errors.
    """

    comparable_metrics = [
        {
            "metric": item["label"],
            "first_company_value": item["left_value"],
            "second_company_value": item["right_value"],
            "currency": item["left_currency"],
            "unit": item["left_unit"],
            "difference": item.get("difference"),
            "percentage_difference": item.get("percentage_difference"),
            "first_source_page": item.get("left_page"),
            "second_source_page": item.get("right_page"),
        }
        for item in comparison["comparisons"]
        if item["comparable"]
    ]

    if not comparable_metrics:
        raise ValueError(
            "No comparable financial metrics are available."
        )

    payload = {
        "first_company": comparison["left"],
        "second_company": comparison["right"],
        "net_profit_margins": comparison["ratios"],
        "comparable_metrics": comparable_metrics,
        "comparison_warnings": comparison["warnings"],
    }

    prompt = f"""
You are a careful financial statement analyst.

Analyze the following comparison between two companies.

DATA:
{json.dumps(payload, indent=2)}

STRICT RULES:
1. Use only the supplied financial data.
2. Never invent financial figures or external company information.
3. Do not assume that a higher value is automatically better.
4. Explain differences using the supplied values.
5. The percentage difference is calculated relative to the second company.
6. Distinguish profitability, asset size, liabilities, equity and cash flow.
7. Do not claim that a company is financially healthier based on one metric.
8. Mention missing information and comparison limitations.
9. Do not provide investment recommendations, stock price predictions,
   or buy/sell/hold advice.
10. Do not confuse correlation with causation.
11. Mention fiscal years and currency units where relevant.

Write a structured report with these headings:

## Executive Summary
Briefly compare the two companies.

## Revenue and Profitability
Discuss revenue, net income and net profit margins.

## Balance Sheet Comparison
Discuss assets, liabilities and shareholders' equity.

## Operating Cash Flow
Compare reported operating cash flow.

## Relative Strengths and Observations
Identify meaningful differences supported by the data.

## Limitations
Explain what cannot be concluded from the available metrics.

Keep the report clear, professional and specific.
Do not repeat unsupported claims.
"""

    response = None
    last_error = None

    # Retry temporary Gemini availability failures.
    for attempt in range(3):
        try:
            response = client.models.generate_content(
                model=settings.GEMINI_MODEL,
                contents=prompt,
            )

            if response and response.text:
                return response.text.strip()

            raise ValueError("Gemini returned an empty response.")

        except Exception as e:
            last_error = e

            if attempt < 2:
                wait_time = 2 ** (attempt + 1)
                print(
                    f"Gemini attempt {attempt + 1} failed: {e}. "
                    f"Retrying in {wait_time} seconds..."
                )
                time.sleep(wait_time)

    raise RuntimeError(
        f"Comparative insight generation failed after 3 attempts: "
        f"{last_error}"
    )
