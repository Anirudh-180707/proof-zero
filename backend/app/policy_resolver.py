import re
from datetime import date
from app.models import Document


INVALID_STATUSES = {"withdrawn", "revoked", "invalid", "superseded"}


def resolve_documents(documents: list[Document]) -> list[Document]:
    """Remove explicitly replaced and invalid documents."""
    replaced_ids = set()
    document_ids = {doc.id for doc in documents}

    for doc in documents:
        if doc.supersedes and doc.supersedes in document_ids:
            replaced_ids.add(doc.supersedes)

        if doc.corrects and doc.corrects in document_ids:
            replaced_ids.add(doc.corrects)

    return [
        doc for doc in documents
        if doc.id not in replaced_ids
        and doc.status.lower() not in INVALID_STATUSES
    ]


def _policy_rank(document: Document) -> tuple:
    """Rank policies by publication status, authority and effective date."""
    status = document.status.lower()
    text = document.text.lower()

    # Explicit status labels in policy text override the default status.
    if re.search(r"\bdraft\b", text):
        status = "draft"
    elif re.search(r"\bfinal\b", text):
        status = "final"

    status_rank = {
        "final": 3,
        "published": 3,
        "active": 2,
        "draft": 1
    }.get(status, 0)

    authority_rank = {
        "government": 4,
        "official": 4,
        "university": 3,
        "institution": 3,
        "unknown": 1
    }.get(document.authority.lower(), 1)

    try:
        effective_date = date.fromisoformat(
            document.effective_date or "0001-01-01"
        )
    except (ValueError, TypeError):
        effective_date = date.min

    return status_rank, authority_rank, effective_date


def extract_policy_threshold(document: Document) -> float | None:
    """Extract a CGPA threshold from structured data or document text."""
    data = document.model_dump()

    for key in ("minimum_cgpa", "cgpa_threshold"):
        value = data.get(key)
        if value is not None:
            try:
                return float(value)
            except (ValueError, TypeError):
                pass

    patterns = [
        r"(?:minimum|min\.?)\s*(?:CGPA|GPA)\s*(?:required)?\s*(?:is|of|:)?\s*(\d+(?:\.\d+)?)",
        r"(?:CGPA|GPA)\s+of\s+(?:at least|no less than)\s*(\d+(?:\.\d+)?)",
        r"(?:CGPA|GPA)\s*(?:must be|should be|at least|>=|greater than or equal to)\s*(\d+(?:\.\d+)?)"
    ]

    for pattern in patterns:
        match = re.search(pattern, document.text, re.IGNORECASE)
        if match:
            return float(match.group(1))

    return None


def select_effective_policy(
    policies: list[Document]
) -> tuple[Document | None, bool]:
    """
    Select the highest-ranked policy.
    Detect conflicting thresholds among equally ranked policies.
    """
    if not policies:
        return None, False

    ranked = sorted(
        policies,
        key=lambda doc: (_policy_rank(doc), doc.id),
        reverse=True
    )

    best_rank = _policy_rank(ranked[0])

    equally_ranked = [
        policy for policy in ranked
        if _policy_rank(policy) == best_rank
    ]

    thresholds = [
        extract_policy_threshold(policy)
        for policy in equally_ranked
    ]

    # A single policy with a missing threshold is incomplete, not conflicting.
    if len(equally_ranked) == 1:
        return ranked[0], False

    # Multiple equally ranked policies must provide matching thresholds.
    if any(threshold is None for threshold in thresholds):
        return None, True

    if len(set(thresholds)) > 1:
        return None, True

    return ranked[0], False


