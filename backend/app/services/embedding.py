
_model = None


def get_embedding_model():

    """
    Load FastEmbed only once.
    Keep CPU usage controlled for Render's free instance.
    """

    global _model

    if _model is None:

        print(
            "[EMBEDDING] Loading FastEmbed model...",
            flush=True
        )

        from fastembed import TextEmbedding

        _model = TextEmbedding(
            model_name="sentence-transformers/all-MiniLM-L6-v2",
            threads=1
        )

        print(
            "[EMBEDDING] Model loaded successfully!",
            flush=True
        )

    return _model


def generate_embedding(text: str):

    """Generate embedding for one text."""

    if not text or not text.strip():

        raise ValueError(
            "Input text cannot be empty."
        )

    model = get_embedding_model()

    embedding = next(
        iter(
            model.embed(
                [text],
                batch_size=1
            )
        )
    )

    return embedding.tolist()


def generate_embeddings(
    texts: list[str],
    batch_size: int = 8
):

    """
    Generate embeddings in small batches.
    Avoid unnecessary intermediate memory allocation.
    """

    if not texts:
        return []

    model = get_embedding_model()

    embeddings = model.embed(
        texts,
        batch_size=batch_size
    )

    return [
        embedding.tolist()
        for embedding in embeddings
    ]
