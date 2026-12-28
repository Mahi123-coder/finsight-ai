
_model = None


def get_embedding_model():
    """
    Load the FastEmbed model only when embeddings are required.
    Uses the same 384-dimensional all-MiniLM-L6-v2 model
    as the previous SentenceTransformers implementation.
    """
    global _model

    if _model is None:
        print("Loading FastEmbed embedding model...")

        from fastembed import TextEmbedding

        _model = TextEmbedding(
            model_name="sentence-transformers/all-MiniLM-L6-v2"
        )

        print("FastEmbed model loaded successfully.")

    return _model


def generate_embedding(text: str):
    """Generate an embedding for a single text."""
    if not text or not text.strip():
        raise ValueError("Input text cannot be empty.")

    model = get_embedding_model()

    embedding = list(model.embed([text]))[0]

    return embedding.tolist()


def generate_embeddings(texts: list[str]):
    """Generate embeddings for multiple texts."""
    if not texts:
        return []

    model = get_embedding_model()

    embeddings = model.embed(texts)

    return [embedding.tolist() for embedding in embeddings]
