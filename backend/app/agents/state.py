
from typing import Any, TypedDict


class FinancialAgentState(TypedDict, total=False):
    # User input
    question: str
    document_id: int

    # Agent decision
    intent: str
    selected_tools: list[str]

    # Tool results
    retrieved_context: list[dict[str, Any]]
    financial_metrics: list[dict[str, Any]]
    tool_results: list[dict[str, Any]]

    # Final response
    answer: str
    sources: list[dict[str, Any]]

    # Execution tracking
    execution_steps: list[str]
    error: str
