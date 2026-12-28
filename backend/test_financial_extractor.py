
from app.services.financial_extractor import extract_financial_metrics

sample_text = """
Apple Inc. reported total net sales of
391,035 million US dollars for fiscal year 2024.

Net income was 93,736 million US dollars.
Total assets were 364,980 million US dollars.
"""

result = extract_financial_metrics(
    extracted_text=sample_text,
    company_name="Apple Inc.",
    fiscal_year=2024
)

print(result)
