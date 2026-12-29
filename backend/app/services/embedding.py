
_model = None


def get_embedding_model():
    """
    Load FastEmbed only once.
    Use one CPU thread to reduce resource consumption.
    """

    global _model

    if _model is None:
        print("Loading FastEmbed embedding model...")

        from fastembed import TextEmbedding

        _model = TextEmbedding(
            model_name="sentence-transformers/all-MiniLM-L6-v2",
            threads=1
        )

        print("FastEmbed model loaded successfully.")

    return _model


def generate_embedding(text: str):
    """Generate an embedding for a single text."""

    if not text or not text.strip():
        raise ValueError("Input text cannot be empty.")

    model = get_embedding_model()

    embedding = list(model.embed([text], batch_size=1))[0]

    return embedding.tolist()


def generate_embeddings(texts: list[str], batch_size: int = 8):
    """Generate embeddings in small batches."""

    if not texts:
        return []

    model = get_embedding_model()

    embeddings = model.embed(
        texts,
        batch_size=batch_size
    )

    return [embedding.tolist() for embedding in embeddings]
