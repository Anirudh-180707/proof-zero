from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def valid_payload():
    return {
        "case_id": "API-TEST-001",
        "question": "Is this student eligible?",
        "documents": [
            {
                "id": "P1",
                "document_type": "policy",
                "minimum_cgpa": 7.0,
                "text": "Minimum CGPA required is 7.0."
            },
            {
                "id": "A1",
                "document_type": "academic",
                "cgpa": 8.2,
                "text": "Official student CGPA is 8.2."
            },
            {
                "id": "B1",
                "document_type": "backlog",
                "active_backlogs": 0,
                "text": "No active backlogs."
            }
        ]
    }


def test_health_endpoint():
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy"}


def test_root_endpoint():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["project"] == "PROOF//ZERO"


def test_valid_context_war_request():
    response = client.post(
        "/api/context-war",
        json=valid_payload()
    )

    assert response.status_code == 200

    data = response.json()

    assert data["case_id"] == "API-TEST-001"
    assert data["decision"] == "eligible"
    assert set(data["evidence"]) == {"P1", "A1", "B1"}


def test_evidence_ids_belong_to_submitted_documents():
    payload = valid_payload()

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 200

    submitted_ids = {
        document["id"] for document in payload["documents"]
    }

    returned_ids = set(response.json()["evidence"])

    assert returned_ids.issubset(submitted_ids)


def test_missing_documents_rejected():
    payload = valid_payload()
    payload["documents"] = []

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 422


def test_duplicate_document_ids_rejected():
    payload = valid_payload()
    payload["documents"][1]["id"] = "P1"

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 422


def test_blank_document_id_rejected():
    payload = valid_payload()
    payload["documents"][0]["id"] = "   "

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 422


def test_blank_case_id_rejected():
    payload = valid_payload()
    payload["case_id"] = "   "

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 422


def test_blank_question_rejected():
    payload = valid_payload()
    payload["question"] = "   "

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 422


def test_evidence_limit_is_five():
    payload = valid_payload()

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 200

    evidence = response.json()["evidence"]

    assert 1 <= len(evidence) <= 5
    assert len(evidence) == len(set(evidence))

def test_all_invalid_documents_return_auditable_evidence():
    payload = valid_payload()

    for document in payload["documents"]:
        document["status"] = "withdrawn"

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 200

    data = response.json()

    assert data["decision"] == "insufficient_info"
    assert len(data["evidence"]) == 1
    assert data["evidence"][0] in {
        document["id"] for document in payload["documents"]
    }
    assert "audit traceability" in data["explanation"]

def test_equal_authority_policy_with_missing_threshold_is_conflict():
    payload = valid_payload()

    payload["documents"].append({
        "id": "P2",
        "document_type": "policy",
        "authority": "university",
        "status": "final",
        "effective_date": "2026-01-01",
        "text": "Final university eligibility policy."
    })

    payload["documents"][0]["authority"] = "university"
    payload["documents"][0]["status"] = "final"
    payload["documents"][0]["effective_date"] = "2026-01-01"

    response = client.post("/api/context-war", json=payload)

    assert response.status_code == 200

    data = response.json()

    assert data["decision"] == "insufficient_info"
    assert "conflicting" in data["explanation"].lower()
    assert set(data["evidence"]) == {"P1", "P2"}
