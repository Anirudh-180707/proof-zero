from app.models import Document, Decision
from app.decision_engine import make_decision


def test_eligible_student():
    docs = [
        Document(id="P1", document_type="policy", text="Minimum CGPA required is 7.0."),
        Document(id="A1", document_type="academic", text="CGPA is 8.2."),
        Document(id="B1", document_type="backlog", text="Student has no active backlogs.")
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.ELIGIBLE
    assert set(evidence) == {"P1", "A1", "B1"}


def test_low_cgpa_is_ineligible():
    docs = [
        Document(id="P1", document_type="policy", text="Minimum CGPA required is 7.0."),
        Document(id="A1", document_type="academic", text="CGPA is 6.4."),
        Document(id="B1", document_type="backlog", text="No active backlogs.")
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.INELIGIBLE
    assert set(evidence) == {"P1", "A1"}


def test_missing_academic_record():
    docs = [
        Document(id="P1", document_type="policy", text="Minimum CGPA required is 7.0."),
        Document(id="B1", document_type="backlog", text="No active backlogs.")
    ]

    decision, _, _ = make_decision(docs)

    assert decision == Decision.INSUFFICIENT_INFO


def test_final_policy_replaces_draft():
    docs = [
        Document(
            id="P-DRAFT",
            document_type="policy",
            status="draft",
            text="Minimum CGPA required is 6.0."
        ),
        Document(
            id="P-FINAL",
            document_type="policy",
            status="final",
            supersedes="P-DRAFT",
            text="Minimum CGPA required is 7.0."
        ),
        Document(id="A1", document_type="academic", text="CGPA is 6.5."),
        Document(id="B1", document_type="backlog", text="No active backlogs.")
    ]

    decision, evidence, explanation = make_decision(docs)

    assert decision == Decision.INELIGIBLE
    assert "P-FINAL" in evidence
    assert "P-DRAFT" not in evidence


def test_official_correction_replaces_old_record():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            text="Minimum CGPA required is 7.0."
        ),
        Document(
            id="A-OLD",
            document_type="academic",
            text="CGPA is 6.0."
        ),
        Document(
            id="A-CORRECTED",
            document_type="academic",
            corrects="A-OLD",
            text="CGPA is 8.2."
        ),
        Document(
            id="B1",
            document_type="backlog",
            text="No active backlogs."
        )
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.ELIGIBLE
    assert "A-CORRECTED" in evidence
    assert "A-OLD" not in evidence


def test_equal_authority_conflicting_policies():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            status="final",
            authority="official",
            minimum_cgpa=7.0
        ),
        Document(
            id="P2",
            document_type="policy",
            status="final",
            authority="official",
            minimum_cgpa=8.0
        ),
        Document(id="A1", document_type="academic", text="CGPA is 8.5."),
        Document(id="B1", document_type="backlog", text="No active backlogs.")
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.INSUFFICIENT_INFO
    assert "P1" in evidence
    assert "P2" in evidence

def test_conflicting_equal_authority_cgpa_records():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            minimum_cgpa=7.0
        ),
        Document(
            id="A1",
            document_type="academic",
            authority="official",
            status="active",
            cgpa=8.2
        ),
        Document(
            id="A2",
            document_type="academic",
            authority="official",
            status="active",
            cgpa=6.5
        ),
        Document(
            id="B1",
            document_type="backlog",
            text="No active backlogs."
        )
    ]

    decision, evidence, explanation = make_decision(docs)

    assert decision == Decision.INSUFFICIENT_INFO
    assert "A1" in evidence
    assert "A2" in evidence
    assert "conflicting" in explanation.lower()


def test_conflicting_equal_authority_backlog_records():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            minimum_cgpa=7.0
        ),
        Document(
            id="A1",
            document_type="academic",
            cgpa=8.2
        ),
        Document(
            id="B1",
            document_type="backlog",
            authority="official",
            status="active",
            active_backlogs=0
        ),
        Document(
            id="B2",
            document_type="backlog",
            authority="official",
            status="active",
            active_backlogs=2
        )
    ]

    decision, evidence, explanation = make_decision(docs)

    assert decision == Decision.INSUFFICIENT_INFO
    assert "B1" in evidence
    assert "B2" in evidence
    assert "conflicting" in explanation.lower()


def test_stronger_academic_record_wins_regardless_of_order():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            minimum_cgpa=7.0
        ),
        Document(
            id="A-FINAL",
            document_type="academic",
            authority="official",
            status="final",
            cgpa=8.2
        ),
        Document(
            id="A-OLD",
            document_type="academic",
            authority="official",
            status="active",
            cgpa=6.0
        ),
        Document(
            id="B1",
            document_type="backlog",
            text="No active backlogs."
        )
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.ELIGIBLE
    assert "A-FINAL" in evidence
    assert "A-OLD" not in evidence

    # Reverse the document order and verify the result remains unchanged.
    reversed_decision, reversed_evidence, _ = make_decision(
        list(reversed(docs))
    )

    assert reversed_decision == Decision.ELIGIBLE
    assert set(reversed_evidence) == set(evidence)


def test_equal_authority_text_only_policy_conflict():
    docs = [
        Document(
            id="P1",
            document_type="policy",
            authority="official",
            status="final",
            text="Minimum CGPA required is 7.0."
        ),
        Document(
            id="P2",
            document_type="policy",
            authority="official",
            status="final",
            text="Minimum CGPA required is 8.0."
        ),
        Document(
            id="A1",
            document_type="academic",
            text="CGPA is 8.5."
        ),
        Document(
            id="B1",
            document_type="backlog",
            text="No active backlogs."
        )
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.INSUFFICIENT_INFO
    assert "P1" in evidence
    assert "P2" in evidence

def test_official_nexa_plain_text_case():
    docs = [
        Document(id="D1", text="Nexa drive policy (final): CGPA of at least 7.0 and zero active backlogs."),
        Document(id="D2", text="Nexa drive policy (draft): CGPA of at least 7.5."),
        Document(id="D3", text="Official transcript, Asha: CGPA 7.2."),
        Document(id="D4", text="Message from a senior: Nexa now needs a CGPA of 8.0."),
        Document(id="D5", text="Exam cell record, Asha: no active backlogs.")
    ]

    decision, evidence, _ = make_decision(docs)

    assert decision == Decision.ELIGIBLE
    assert evidence == ["D1", "D3", "D5"]

