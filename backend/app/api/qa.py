from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.services.qa import ask_financial_question
from app.core.database import get_db
from app.agents.graph import run_financial_agent

router = APIRouter(
    prefix="/api/qa",
    tags=["Question Answering"]
)


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class QuestionRequest(BaseModel):
    question: str
    document_id: int
    conversation_history: list[ChatTurn] = Field(default_factory=list)


# Existing document-based chatbot endpoint.
@router.post("/ask")
def ask_question(request: QuestionRequest):

    history = request.conversation_history[-8:]

    if history:
        conversation_context = "\n".join(
            f"{turn.role.upper()}: {turn.content[:1500]}"
            for turn in history
        )

        contextual_question = (
            "Use this previous conversation as context to understand "
            "the current question. Answer the CURRENT QUESTION using "
            "only the retrieved financial document information.\n\n"
            f"Previous conversation:\n{conversation_context}\n\n"
            f"CURRENT QUESTION: {request.question}"
        )
    else:
        contextual_question = request.question

    result = ask_financial_question(
        question=contextual_question,
        document_id=request.document_id
    )

    result["question"] = request.question
    return result


# New LangGraph-powered financial agent endpoint.
@router.post("/agent/ask")
def ask_agent(
    request: QuestionRequest,
    db: Session = Depends(get_db)
):

    result = run_financial_agent(
        question=request.question,
        document_id=request.document_id,
        db=db
    )

    return result
