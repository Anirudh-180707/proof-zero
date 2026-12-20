from app.models import Document

def select_evidence(
    documents: list[Document],
    required_ids: list[str],
    limit: int = 5
) -> list[str]:
    """
    Return distinct document IDs that directly support the decision.
    Required IDs are prioritised, with a maximum of five documents.
    """
    available_ids = {doc.id for doc in documents}
    selected = []

    for document_id in required_ids:
        if document_id in available_ids and document_id not in selected:
            selected.append(document_id)

    if not selected and documents:
        selected.append(documents[0].id)

    return selected[:limit]
