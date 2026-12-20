from app.models import Document


def build_evidence_graph(
    documents: list[Document],
    evidence_ids: list[str],
    decision: str
) -> dict:
    """
    Build an explainable graph showing how selected evidence
    contributes to the final decision.
    """

    document_map = {doc.id: doc for doc in documents}

    nodes = []
    edges = []

    for document_id in evidence_ids:
        document = document_map.get(document_id)

        if not document:
            continue

        doc_type = document.document_type.lower()

        if "policy" in doc_type or "eligibility" in doc_type:
            role = "defines_requirement"
        elif "backlog" in doc_type or "arrear" in doc_type:
            role = "proves_backlog_status"
        elif "academic" in doc_type or "cgpa" in doc_type:
            role = "proves_academic_performance"
        else:
            role = "supporting_record"

        nodes.append({
            "id": document.id,
            "type": doc_type,
            "role": role,
            "description": document.text or document.content
        })

        edges.append({
            "source": document.id,
            "target": "FINAL_DECISION",
            "relationship": "supports"
        })

    nodes.append({
        "id": "FINAL_DECISION",
        "type": "decision",
        "role": "conclusion",
        "description": decision
    })

    return {
        "nodes": nodes,
        "edges": edges
    }
