
from uuid import uuid4

from qdrant_client import QdrantClient
from qdrant_client.models import (
    PointStruct,
    VectorParams,
    Distance,
    PayloadSchemaType
)

from app.services.embedding import generate_embeddings
from app.config import settings


COLLECTION_NAME = "financial_documents"

BATCH_SIZE = 8


# -----------------------------------------
# QDRANT CLIENT
# -----------------------------------------

client = QdrantClient(
    url=settings.QDRANT_URL,
    api_key=settings.QDRANT_API_KEY,
    timeout=120
)


# -----------------------------------------
# TEST QDRANT CONNECTION
# -----------------------------------------

def test_connection():

    try:
        collections = client.get_collections()

        print(
            "[QDRANT] Connected successfully!",
            flush=True
        )

        print(collections, flush=True)

    except Exception as e:

        print(
            "[QDRANT] Connection failed:",
            str(e),
            flush=True
        )

        raise


# -----------------------------------------
# CREATE COLLECTION
# -----------------------------------------

def create_collection():

    try:

        if client.collection_exists(COLLECTION_NAME):

            print(
                "[QDRANT] Collection already exists.",
                flush=True
            )

            return

        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(
                size=384,
                distance=Distance.COSINE
            )
        )

        print(
            "[QDRANT] Collection created successfully!",
            flush=True
        )

    except Exception as e:

        print(
            "[QDRANT] Collection creation failed:",
            str(e),
            flush=True
        )

        raise


# -----------------------------------------
# STORE DOCUMENT CHUNKS
# -----------------------------------------

def store_chunks(chunks: list, document_id: int):

    if not chunks:

        print(
            "[QDRANT] No chunks available.",
            flush=True
        )

        return

    total_chunks = len(chunks)

    total_batches = (
        total_chunks + BATCH_SIZE - 1
    ) // BATCH_SIZE

    print(
        f"[QDRANT] Processing {total_chunks} chunks "
        f"in {total_batches} batches.",
        flush=True
    )

    try:

        for start in range(
            0,
            total_chunks,
            BATCH_SIZE
        ):

            batch = chunks[
                start:start + BATCH_SIZE
            ]

            # Extract only current batch text.
            texts = [
                chunk["text"]
                for chunk in batch
            ]

            # Generate embeddings for current batch.
            embeddings = generate_embeddings(texts)

            points = []

            for chunk, embedding in zip(
                batch,
                embeddings
            ):

                points.append(
                    PointStruct(
                        id=str(uuid4()),

                        vector=embedding,

                        payload={
                            "document_id": document_id,
                            "chunk_index": chunk["chunk_index"],
                            "page_number": chunk["page_number"],
                            "text": chunk["text"]
                        }
                    )
                )

            # Upload current batch to Qdrant.
            client.upsert(
                collection_name=COLLECTION_NAME,
                points=points,
                wait=True,
                timeout=120
            )

            processed = min(
                start + len(batch),
                total_chunks
            )

            print(
                f"[QDRANT] Batch "
                f"{(start // BATCH_SIZE) + 1}/{total_batches} "
                f"completed: {processed}/{total_chunks}",
                flush=True
            )

            # Release temporary references.
            del texts
            del embeddings
            del points
            del batch

        print(
            f"[QDRANT] Successfully stored "
            f"{total_chunks} chunks for document "
            f"{document_id}.",
            flush=True
        )

    except Exception as e:

        print(
            "[QDRANT] Error storing chunks:",
            str(e),
            flush=True
        )

        raise


# -----------------------------------------
# CREATE PAYLOAD INDEX
# -----------------------------------------

def create_payload_index():

    try:

        client.create_payload_index(
            collection_name=COLLECTION_NAME,
            field_name="document_id",
            field_schema=PayloadSchemaType.INTEGER,
            wait=True
        )

        print(
            "[QDRANT] Document ID index created successfully!",
            flush=True
        )

    except Exception as e:

        print(
            "[QDRANT] Payload index creation failed:",
            str(e),
            flush=True
        )

        raise
