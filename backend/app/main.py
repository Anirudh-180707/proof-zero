from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models import ContextWarRequest, ContextWarResponse
from app.decision_engine import make_decision
from app.evidence_graph import build_evidence_graph

app = FastAPI(
    title="PROOF//ZERO",
    description="An adversarial evidence intelligence engine.",
    version="1.1.0"
)

# Allow the React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "project": "PROOF//ZERO",
        "message": "Don't trust the answer. Verify the proof.",
        "status": "running"
    }


@app.get("/api/health")
def health():
    return {"status": "healthy"}


@app.post("/api/context-war", response_model=ContextWarResponse)
def context_war(request: ContextWarRequest):
    decision, evidence, explanation = make_decision(request.documents)

    graph = build_evidence_graph(
        request.documents,
        evidence,
        decision.value
    )

    return ContextWarResponse(
        case_id=request.case_id,
        decision=decision,
        evidence=evidence,
        explanation=explanation,
        evidence_graph=graph
    )
