
from app.services.retrieval import search_similar_chunks


def search_financial_document(
    question: str,
    document_id: int,
    limit: int = 5
) -> dict:
    """
    Retrieve relevant financial document passages
    using the existing Qdrant RAG pipeline.
    """

    chunks = search_similar_chunks(
        query=question,
        document_id=document_id,
        limit=limit
    )

    if not chunks:
        return {
            "success": False,
            "message": "No relevant information found.",
            "results": []
        }

    results = []

    for chunk in chunks:
        results.append({
            "page_number": chunk["page_number"],
            "chunk_index": chunk["chunk_index"],
            "text": chunk["text"],
            "similarity_score": chunk["similarity_score"]
        })

    return {
        "success": True,
        "document_id": document_id,
        "results": results
    }
