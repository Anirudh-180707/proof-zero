from enum import Enum
from pydantic import BaseModel, Field, ConfigDict, model_validator


class Decision(str, Enum):
    ELIGIBLE = "eligible"
    INELIGIBLE = "ineligible"
    INSUFFICIENT_INFO = "insufficient_info"


class Document(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str = Field(min_length=1)
    text: str = ""
    content: str = ""
    document_type: str = "unknown"
    authority: str = "unknown"
    status: str = "active"
    effective_date: str | None = None
    supersedes: str | None = None
    corrects: str | None = None

    @model_validator(mode="after")
    def ensure_document_text(self):
        self.id = self.id.strip()

        if not self.id:
            raise ValueError("Document ID cannot be blank.")

        if not self.text and self.content:
            self.text = self.content

        if not self.content and self.text:
            self.content = self.text

        return self


class ContextWarRequest(BaseModel):
    case_id: str = Field(min_length=1)
    question: str = Field(min_length=1)
    documents: list[Document] = Field(min_length=1)

    @model_validator(mode="after")
    def validate_request(self):
        self.case_id = self.case_id.strip()
        self.question = self.question.strip()

        if not self.case_id:
            raise ValueError("Case ID cannot be blank.")

        if not self.question:
            raise ValueError("Question cannot be blank.")

        ids = [doc.id for doc in self.documents]

        if len(ids) != len(set(ids)):
            raise ValueError("Document IDs must be unique.")

        return self


class EvidenceNode(BaseModel):
    id: str
    type: str
    role: str
    description: str


class EvidenceEdge(BaseModel):
    source: str
    target: str
    relationship: str


class EvidenceGraph(BaseModel):
    nodes: list[EvidenceNode]
    edges: list[EvidenceEdge]


class ContextWarResponse(BaseModel):
    case_id: str
    decision: Decision
    evidence: list[str] = Field(min_length=1, max_length=5)
    explanation: str = ""
    evidence_graph: EvidenceGraph

    @model_validator(mode="after")
    def validate_evidence(self):
        if len(self.evidence) != len(set(self.evidence)):
            raise ValueError("Evidence IDs must be distinct.")

        if any(not item.strip() for item in self.evidence):
            raise ValueError("Evidence IDs cannot be blank.")

        return self
