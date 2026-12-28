
def split_text_into_chunks(
    text: str,
    page_number: int,
    chunk_size: int = 1000,
    overlap: int = 150
):
    """
    Split PDF page text into smaller overlapping chunks.
    Preserve the original page number for citations.
    """

    chunks = []

    # Remove unnecessary whitespace
    text = " ".join(text.split())

    start = 0
    chunk_index = 0

    while start < len(text):

        end = start + chunk_size

        chunk_text = text[start:end]

        if chunk_text.strip():

            chunks.append({
                "chunk_index": chunk_index,
                "page_number": page_number,
                "text": chunk_text
            })

            chunk_index += 1

        if end >= len(text):
            break

        start = end - overlap

    return chunks
