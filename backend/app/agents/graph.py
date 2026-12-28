
import json
import re

from sqlalchemy.orm import Session

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from app.config import settings

from app.tools.financial_data_tool import get_financial_data
from app.tools.document_search_tool import search_financial_document
from app.tools.ratio_calculator_tool import calculate_financial_ratios


def normalize_metric_name(name: str) -> str:
    """
    Normalize financial metric names so that variations such as
    'net_income', 'Net Income', and 'net-income' match.
    """
    return re.sub(r"[^a-z0-9]", "", name.lower())


def build_financial_agent(db: Session):
    """
    Build a request-scoped financial analysis agent.
    The database session is shared only with this agent instance.
    """

    @tool
    def retrieve_financial_data(document_id: int) -> str:
        """
        Retrieve extracted financial metrics and company information
        from PostgreSQL for a specific document.
        Use this tool for reported financial figures.
        """
        result = get_financial_data(db, document_id)

        return json.dumps(result, default=str)

    @tool
    def search_document(question: str, document_id: int) -> str:
        """
        Search an uploaded financial PDF using semantic vector retrieval.
        Use this for financial statement explanations, disclosures,
        notes, and other information contained in the document.
        """
        result = search_financial_document(
            question=question,
            document_id=document_id,
            limit=5
        )

        return json.dumps(result, default=str)

    @tool
    def calculate_ratios(document_id: int) -> str:
        """
        Calculate net profit margin, return on assets,
        return on equity, and the total-liabilities-to-equity proxy
        using extracted financial metrics from PostgreSQL.
        """
        result = get_financial_data(db, document_id)

        if not result.get("success"):
            return json.dumps(result, default=str)

        aliases = {
            "revenue": [
                "revenue",
                "total revenue",
                "net sales"
            ],
            "net_income": [
                "net income",
                "net profit",
                "profit after tax"
            ],
            "total_assets": [
                "total assets"
            ],
            "total_liabilities": [
                "total liabilities"
            ],
            "total_equity": [
                "total equity",
                "shareholders equity",
                "stockholders equity"
            ]
        }

        # Convert every alias into its normalized form.
        normalized_aliases = {
            normalize_metric_name(alias): canonical_name
            for canonical_name, possible_names in aliases.items()
            for alias in possible_names
        }

        normalized_metrics = {}

        for metric in result.get("metrics", []):
            original_name = metric.get("metric_name", "")
            normalized_name = normalize_metric_name(original_name)

            canonical_name = normalized_aliases.get(normalized_name)

            if canonical_name:
                normalized_metrics[canonical_name] = float(
                    metric["value"]
                )

        # Calculate ratios using the existing calculation service.
        ratio_result = calculate_financial_ratios(normalized_metrics)

        return json.dumps({
            "success": True,
            "company_name": result.get("company_name"),
            "fiscal_year": result.get("fiscal_year"),
            "available_metrics": normalized_metrics,
            "ratios": ratio_result
        }, default=str)

    # Initialize Gemini model.
    model = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0
    )

    tools = [
        retrieve_financial_data,
        search_document,
        calculate_ratios
    ]

    system_prompt = """
You are FinSight AI, an intelligent financial analysis agent.

Your responsibility is to analyze uploaded financial documents
and answer financial questions accurately using the available tools.

TOOL SELECTION RULES:

1. Use retrieve_financial_data for reported financial metrics.
2. Use search_document for explanations, disclosures and PDF content.
3. Use calculate_ratios for profitability, returns and leverage ratios.
4. Use multiple tools when the question requires information from
   different sources.
5. Do not claim a tool was executed unless it was actually executed.

FINANCIAL ACCURACY RULES:

1. Never invent financial figures, company details or page references.
2. Use only the document_id supplied in the user's question.
3. Clearly distinguish reported figures from calculated ratios.
4. If a metric is unavailable, explicitly state that it is unavailable.
5. Never substitute a different financial metric without explaining it.
6. Explain the formula used when reporting calculated ratios.
7. Mention relevant limitations of financial calculations.
8. Use the currency and units returned by the tools.
9. Do not mix figures from different fiscal years.
10. If the available information is insufficient, explain what is missing.

RATIO INTERPRETATION:

1. Net Profit Margin = Net Income / Revenue * 100.
2. Return on Assets = Net Income / Total Assets * 100.
3. Return on Equity = Net Income / Total Equity * 100.
4. The debt-to-equity calculation currently uses Total Liabilities
   divided by Total Equity. Identify this as a total-liabilities-to-equity
   proxy, not interest-bearing debt-to-equity.
5. The current ROA and ROE calculations use year-end balances,
   not average balances. State this limitation.

RESPONSE FORMAT:

Provide a clear and structured financial analysis.

Include:
- Executive summary
- Relevant financial figures
- Calculated ratios, where available
- Interpretation of results
- Data limitations

Always ground your answer in the actual tool results.
"""

    agent = create_react_agent(
        model=model,
        tools=tools,
        prompt=system_prompt
    )

    return agent


def run_financial_agent(
    question: str,
    document_id: int,
    db: Session
) -> dict:
    """
    Execute the financial analysis agent and return its answer,
    along with the tools executed during the request.
    """

    agent = build_financial_agent(db)

    user_message = (
        f"Document ID: {document_id}\n"
        f"User question: {question}"
    )

    try:
        result = agent.invoke({
            "messages": [
                {
                    "role": "user",
                    "content": user_message
                }
            ]
        })

        messages = result.get("messages", [])

        final_message = messages[-1] if messages else None

        answer = (
            final_message.content
            if final_message is not None
            else "The agent could not generate an answer."
        )

        # Handle Gemini responses containing multiple content blocks.
        if isinstance(answer, list):
            answer = "\n".join(
                item.get("text", "")
                for item in answer
                if isinstance(item, dict)
            )

        execution_steps = []

        for message in messages:
            if getattr(message, "type", "") == "tool":
                execution_steps.append(
                    f"Executed tool: {message.name}"
                )

        return {
            "success": True,
            "question": question,
            "document_id": document_id,
            "answer": answer,
            "execution_steps": execution_steps
        }

    except Exception as error:
        return {
            "success": False,
            "question": question,
            "document_id": document_id,
            "answer": "",
            "error": str(error),
            "execution_steps": []
        }
