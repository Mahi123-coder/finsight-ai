
from sentence_transformers import SentenceTransformer

_model = None


def get_embedding_model():
    global _model

    if _model is None:
        print("Loading SentenceTransformer embedding model...")
        _model = SentenceTransformer("all-MiniLM-L6-v2")
        print("Embedding model loaded successfully.")

    return _model


def generate_embedding(text: str):
    model = get_embedding_model()
    embedding = model.encode(text).tolist()
    return embedding


def generate_embeddings(texts: list[str]):
    model = get_embedding_model()
    embeddings = model.encode(texts).tolist()
    return embeddings
