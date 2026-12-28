
from app.vector_store import client, COLLECTION_NAME
from app.services.embedding import generate_embedding


def search_similar_chunks(
    query: str,
    document_id: int,
    limit: int = 5
):
    """
    Search Qdrant for financial document chunks
    that are semantically similar to the user's question.
    """

    try:
        # Step 1: Generate embedding for the user's question
        query_vector = generate_embedding(query)

        # Step 2: Search Qdrant for similar vectors
        results = client.query_points(
            collection_name=COLLECTION_NAME,
            query=query_vector,
            query_filter={
                "must": [
                    {
                        "key": "document_id",
                        "match": {
                            "value": document_id
                        }
                    }
                ]
            },
            limit=limit,
            with_payload=True
        )

        # Step 3: Prepare relevant chunks
        relevant_chunks = []

        for point in results.points:
            relevant_chunks.append({
                "document_id": point.payload["document_id"],
                "page_number": point.payload["page_number"],
                "chunk_index": point.payload["chunk_index"],
                "text": point.payload["text"],
                "similarity_score": point.score
            })

        return relevant_chunks

    except Exception as e:
        print("Error during semantic search:", e)
        raise
