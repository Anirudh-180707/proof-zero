import re
from datetime import date

from app.models import Document, Decision
from app.policy_resolver import (
    resolve_documents,
    select_effective_policy,
    extract_policy_threshold
)
from app.evidence_selector import select_evidence


def get_value(document: Document, *keys):
    data = document.model_dump()

    for key in keys:
        value = data.get(key)
        if value is not None and value != "":
            return value

    return None


def extract_number(text: str, patterns: list[str]):
    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            try:
                return float(match.group(1))
            except ValueError:
                pass

    return None


def extract_student_cgpa(document: Document):
    value = get_value(document, "cgpa", "student_cgpa")

    if value is not None:
        try:
            return float(value)
        except (ValueError, TypeError):
            pass

    return extract_number(
        document.text,
        [r"(?:CGPA|GPA)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)"]
    )


def extract_backlogs(document: Document):
    value = get_value(
        document,
        "active_backlogs",
        "backlog_count",
        "active_backlog_count"
    )

    if value is not None:
        try:
            return int(value)
        except (ValueError, TypeError):
            pass

    text = document.text.lower()

    if re.search(
        r"\bno active backlogs\b|\bzero active backlogs\b|\bno backlogs\b",
        text
    ):
        return 0

    match = re.search(
        r"(?:active backlogs?|backlog count)\s*(?:is|:|=)?\s*(\d+)",
        text,
        re.IGNORECASE
    )

    if match:
        return int(match.group(1))

    return None


def classify_document(document: Document):
    document_type = document.document_type.lower()

    if "policy" in document_type or "eligibility" in document_type:
        return "policy"

    if any(word in document_type for word in ("cgpa", "academic", "grade")):
        return "cgpa"

    if "backlog" in document_type or "arrear" in document_type:
        return "backlog"

    if extract_policy_threshold(document) is not None:
        return "policy"

    if extract_student_cgpa(document) is not None:
        return "cgpa"

    if extract_backlogs(document) is not None:
        return "backlog"

    return "other"


def record_rank(document: Document) -> tuple:
    """Rank records without depending on their input order."""
    status_rank = {
        "final": 3,
        "published": 3,
        "active": 2,
        "draft": 1
    }.get(document.status.lower(), 0)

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


def select_effective_record(records, extractor):
    """
    Select the strongest record.
    Return a conflict when equally ranked records disagree.
    """
    if not records:
        return None, False, []

    ranked = sorted(
        records,
        key=lambda doc: (record_rank(doc), doc.id),
        reverse=True
    )

    best_rank = record_rank(ranked[0])

    equally_ranked = [
        doc for doc in ranked
        if record_rank(doc) == best_rank
    ]

    values = {
        extractor(doc)
        for doc in equally_ranked
    }

    # Missing values cannot establish a reliable record.
    if None in values:
        return None, True, equally_ranked

    if len(values) > 1:
        return None, True, equally_ranked

    return ranked[0], False, equally_ranked


def evaluate(documents: list[Document]):
    active_documents = resolve_documents(documents)

    policies = [
        doc for doc in active_documents
        if classify_document(doc) == "policy"
    ]

    cgpa_records = [
        doc for doc in active_documents
        if classify_document(doc) == "cgpa"
    ]

    backlog_records = [
        doc for doc in active_documents
        if classify_document(doc) == "backlog"
    ]

    policy, policy_conflict = select_effective_policy(policies)

    if policy_conflict:
        return (
            Decision.INSUFFICIENT_INFO,
            [doc.id for doc in policies[:5]],
            "Equally authoritative policies contain conflicting or incomplete CGPA requirements."
        )

    if policy and extract_policy_threshold(policy) is None:
        return (
            Decision.INSUFFICIENT_INFO,
            [policy.id],
            "The effective policy does not specify the required minimum CGPA."
        )

    cgpa_record, cgpa_conflict, competing_cgpa = (
        select_effective_record(cgpa_records, extract_student_cgpa)
    )

    if cgpa_conflict:
        return (
            Decision.INSUFFICIENT_INFO,
            [doc.id for doc in competing_cgpa[:5]],
            "Equally authoritative academic records contain conflicting or incomplete CGPA values."
        )

    backlog_record, backlog_conflict, competing_backlogs = (
        select_effective_record(backlog_records, extract_backlogs)
    )

    if backlog_conflict:
        return (
            Decision.INSUFFICIENT_INFO,
            [doc.id for doc in competing_backlogs[:5]],
            "Equally authoritative backlog records contain conflicting or incomplete values."
        )

    if not policy or not cgpa_record or not backlog_record:
        evidence = []

        for group in (policies, cgpa_records, backlog_records):
            if group:
                evidence.append(group[0].id)

        if not evidence and active_documents:
            evidence.append(active_documents[0].id)

        return (
            Decision.INSUFFICIENT_INFO,
            evidence,
            "The available documents do not establish all required eligibility facts."
        )

    threshold = extract_policy_threshold(policy)
    cgpa = extract_student_cgpa(cgpa_record)
    backlogs = extract_backlogs(backlog_record)

    if threshold is None or cgpa is None or backlogs is None:
        return (
            Decision.INSUFFICIENT_INFO,
            [policy.id, cgpa_record.id, backlog_record.id],
            "One or more required values could not be established."
        )

    if cgpa < threshold:
        return (
            Decision.INELIGIBLE,
            [policy.id, cgpa_record.id],
            f"CGPA {cgpa} is below the required minimum of {threshold}."
        )

    if backlogs > 0:
        return (
            Decision.INELIGIBLE,
            [policy.id, backlog_record.id],
            f"The record shows {backlogs} active backlog(s)."
        )

    return (
        Decision.ELIGIBLE,
        [policy.id, cgpa_record.id, backlog_record.id],
        "The available records satisfy the CGPA and active-backlog requirements."
    )


def make_decision(documents: list[Document]):
    decision, required_ids, explanation = evaluate(documents)
    active_documents = resolve_documents(documents)

    evidence = select_evidence(active_documents, required_ids)

    if not evidence and documents:
        evidence = [documents[0].id]
        explanation = (
            "No valid active records were available. "
            "The submitted document is cited for audit traceability."
        )

    return decision, evidence, explanation


