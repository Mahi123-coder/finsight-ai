
from google import genai

from app.config import settings
from app.services.retrieval import search_similar_chunks


client = genai.Client(
    api_key=settings.GEMINI_API_KEY
)


def ask_financial_question(
    question: str,
    document_id: int,
    limit: int = 5
):
    """
    Retrieve relevant financial passages and generate
    an answer using Gemini with source page references.
    """

    # Step 1: Retrieve relevant chunks
    chunks = search_similar_chunks(
        query=question,
        document_id=document_id,
        limit=limit
    )

    if not chunks:
        return {
            "question": question,
            "document_id": document_id,
            "answer": "I could not find relevant information in this financial document.",
            "sources": []
        }

    # Step 2: Prepare context and citations
    context_parts = []
    sources = []

    for chunk in chunks:
        context_parts.append(
            f"""
Page: {chunk['page_number']}
Financial Information:
{chunk['text']}
"""
        )

        sources.append({
            "page_number": chunk["page_number"],
            "chunk_index": chunk["chunk_index"],
            "similarity_score": chunk["similarity_score"]
        })

    context = "\n".join(context_parts)

    # Step 3: Create prompt for Gemini
    prompt = f"""
You are FinSight AI, a financial research assistant.

Answer the user's question using ONLY the financial
information provided below.

Rules:
1. Do not invent financial figures or facts.
2. If the information is insufficient, clearly say so.
3. Explain financial figures in simple language.
4. Include page citations such as [Page 12].
5. Distinguish reported figures from your own calculations.

FINANCIAL DOCUMENT CONTEXT:

{context}

USER QUESTION:

{question}

Provide a clear and concise answer with page citations.
"""

    # Step 4: Generate answer using Gemini
    response = client.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=prompt
    )

    # Step 5: Return answer and sources
    return {
        "question": question,
        "document_id": document_id,
        "answer": response.text,
        "sources": sources
    }
