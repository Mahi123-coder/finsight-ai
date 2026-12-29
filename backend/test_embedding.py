
from app.services.embedding import generate_embedding, generate_embeddings

# Test a single embedding
text = "Microsoft reported strong annual revenue growth."

embedding = generate_embedding(text)

print("Single embedding dimension:", len(embedding))
print("First five values:", embedding[:5])

# Test multiple embeddings
texts = [
    "Microsoft revenue increased.",
    "The company reported higher operating profits."
]

embeddings = generate_embeddings(texts)

print("Number of embeddings:", len(embeddings))
print("Dimensions:", [len(e) for e in embeddings])

assert len(embedding) == 384
assert all(len(e) == 384 for e in embeddings)

print("SUCCESS: Embeddings are compatible with the Qdrant collection!")
