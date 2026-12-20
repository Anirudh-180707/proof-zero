# PROOF//ZERO

### Don't trust the answer. Verify the proof.

PROOF//ZERO is an adversarial evidence intelligence engine built for the **Context War** challenge.

It evaluates submitted documents, resolves policy conflicts, identifies relevant evidence, and returns explainable decisions supported by a minimal set of evidence IDs.

## Core Features

- Context Investigation
- Policy Resolution
- Evidence Selection (maximum five IDs)
- Evidence Graph
- Counterfactual Simulator
- Decision History
- Conflict Detection
- Input Validation

## Technology Stack

### Frontend
- React
- Vite
- JavaScript
- React Flow
- Lucide React

### Backend
- Python
- FastAPI
- Pydantic
- Pytest

## Project Structure

```text
proof-zero/
├── backend/
│   ├── app/
│   ├── tests/
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
├── render.yaml
├── README.md
└── .gitignore
```

## Local Setup

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

Backend: http://127.0.0.1:8000

API documentation: http://127.0.0.1:8000/docs

### Frontend

Open another PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Frontend: http://localhost:5173

## Running Tests

From the backend directory:

```powershell
python -m pytest -v
```

## API Endpoint

### POST /api/context-war

Accepts a case ID, decision question, and source documents.

Returns:
- Case ID
- Decision
- Selected evidence IDs
- Explanation
- Evidence graph

Possible decisions:
- eligible
- ineligible
- insufficient_info

## Decision Principles

1. Prefer authoritative and final records.
2. Exclude superseded or invalid documents.
3. Detect equally authoritative conflicts.
4. Avoid unsupported conclusions.
5. Return traceable supporting evidence.

## Deployment

PROOF//ZERO is deployed and publicly accessible.

- **Frontend:** https://proof-zero.vercel.app
- **Backend API:** https://proof-zero-api.onrender.com
- **API Documentation:** https://proof-zero-api.onrender.com/docs

The frontend is hosted on Vercel and the FastAPI backend is hosted on Render.
## Hackathon

Built for the Klymb AI Vibe Code Hackathon under the Context War problem statement.

## AI Usage

AI assistance was used for implementation guidance, debugging, testing, and documentation. Relevant development prompts and AI-assisted workflows are documented in PROMPTS.md.

## License

This project is licensed under the MIT License.


