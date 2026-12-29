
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


# Qdrant client connection
client = QdrantClient(
    url=settings.QDRANT_URL,
    api_key=settings.QDRANT_API_KEY,
    timeout=120
)


def test_connection():
    try:
        collections = client.get_collections()
        print("Qdrant connected successfully!")
        print(collections)

    except Exception as e:
        print("Qdrant connection failed:", e)
        raise


def create_collection():
    try:
        if client.collection_exists(COLLECTION_NAME):
            print("Collection already exists!")
            return

        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(
                size=384,
                distance=Distance.COSINE
            )
        )

        print("Financial documents collection created!")

    except Exception as e:
        print("Collection creation failed:", e)
        raise


def store_chunks(chunks: list, document_id: int):

    if not chunks:
        print("No chunks available to store.")
        return

    try:
        total_chunks = len(chunks)

        print(f"Processing {total_chunks} chunks in batches...")

        stored_count = 0

        for start in range(0, total_chunks, BATCH_SIZE):

            batch_chunks = chunks[start:start + BATCH_SIZE]

            texts = [
                chunk["text"]
                for chunk in batch_chunks
            ]

            # Generate embeddings only for this batch.
            embeddings = generate_embeddings(
                texts,
                batch_size=BATCH_SIZE
            )

            points = []

            for chunk, embedding in zip(batch_chunks, embeddings):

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

            # Upload this batch to Qdrant.
            client.upsert(
                collection_name=COLLECTION_NAME,
                points=points,
                timeout=120
            )

            stored_count += len(points)

            print(
                f"Stored {stored_count}/{total_chunks} chunks"
            )

            # Release temporary batch references.
            del texts
            del embeddings
            del points

        print(
            f"Successfully stored {stored_count} chunks!"
        )

    except Exception as e:
        print("Error storing chunks:", e)
        raise


def create_payload_index():
    try:
        client.create_payload_index(
            collection_name=COLLECTION_NAME,
            field_name="document_id",
            field_schema=PayloadSchemaType.INTEGER
        )

        print("Document ID payload index created successfully!")

    except Exception as e:
        print("Payload index creation failed:", e)
        raise
