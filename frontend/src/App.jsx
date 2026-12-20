import { useState } from "react";
import {
  Shield, LayoutDashboard, ScanSearch, Network, GitBranch,
  History, Settings, Bell, Activity, ArrowUpRight, Command,
  FileText, CheckCircle2, AlertTriangle, ChevronRight, Menu,
  Play, RotateCcw, Database, Braces
} from "lucide-react";
import "./App.css";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "investigate", label: "Investigate", icon: ScanSearch },
  { id: "evidence", label: "Evidence graph", icon: Network },
  { id: "counterfactual", label: "Counterfactual", icon: GitBranch },
  { id: "history", label: "Decision history", icon: History },
];

const sampleDocuments = [
  {
    id: "POLICY-001",
    document_type: "policy",
    authority: "university",
    status: "final",
    effective_date: "2026-01-01",
    minimum_cgpa: 7.0,
    text: "Final eligibility policy. Minimum CGPA required is 7.0."
  },
  {
    id: "ACADEMIC-001",
    document_type: "academic_record",
    authority: "official",
    status: "active",
    cgpa: 8.2,
    text: "Official student academic record. CGPA is 8.2."
  },
  {
    id: "BACKLOG-001",
    document_type: "backlog_record",
    authority: "official",
    status: "active",
    active_backlogs: 0,
    text: "Official record confirms no active backlogs."
  }
];

function App() {
  const [active, setActive] = useState("overview");
  const [caseId, setCaseId] = useState("CASE-001");
  const [question, setQuestion] = useState(
    "Is this student eligible under the current university policy?"
  );
  const [documentsText, setDocumentsText] = useState(
    JSON.stringify(sampleDocuments, null, 2)
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedGraphNode, setSelectedGraphNode] = useState(null);
  const [history, setHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("proofzero-history") || "[]");
    } catch {
      return [];
    }
  });
  const [selectedHistory, setSelectedHistory] = useState(null);
  const [historyFilter, setHistoryFilter] = useState("all");
  const [counterfactualCGPA, setCounterfactualCGPA] = useState(8.2);
  const [counterfactualBacklogs, setCounterfactualBacklogs] = useState(0);
  const [simulationResult, setSimulationResult] = useState(null);
  const [baselineResult, setBaselineResult] = useState(null);
  const [simulationLoading, setSimulationLoading] = useState(false);
  const [simulationError, setSimulationError] = useState("");

  function recordHistory(data, type, details = "") {
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      case_id: data.case_id,
      decision: data.decision,
      evidence: data.evidence,
      explanation: data.explanation,
      type,
      details,
      timestamp: new Date().toISOString()
    };

    let stored = [];
    try {
      stored = JSON.parse(localStorage.getItem("proofzero-history") || "[]");
    } catch {
      stored = [];
    }

    const updated = [record, ...stored].slice(0, 100);
    localStorage.setItem("proofzero-history", JSON.stringify(updated));
    setHistory(updated);
  }

  const activeLabel =
    navigation.find(item => item.id === active)?.label ||
    (active === "settings" ? "Settings" : "Overview");

  async function runAnalysis() {
    setError("");
    setResult(null);

    let documents;
    try {
      documents = JSON.parse(documentsText);
      if (!Array.isArray(documents) || documents.length === 0) {
        throw new Error("Documents must be a non-empty JSON array.");
      }
    } catch (err) {
      setError("Invalid documents JSON: " + err.message);
      return;
    }

    if (!caseId.trim()) {
      setError("Please enter a case ID.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/context-war`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: caseId,
          question,
          documents
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail ? JSON.stringify(data.detail) : "API request failed.");
      }

      setResult(data);
      recordHistory(data, "Investigation", question);
      setActive("investigate");
    } catch (err) {
      setError(
        "Could not connect to the backend. Make sure FastAPI is running on port 8000. " +
        err.message
      );
    } finally {
      setLoading(false);
    }
  }

  function openInvestigation(id) {
    setCaseId(id || "CASE-001");
    setActive("investigate");
    setResult(null);
    setError("");
    setMenuOpen(false);
  }

  function resetForm() {
    setDocumentsText(JSON.stringify(sampleDocuments, null, 2));
    setCaseId("CASE-001");
    setQuestion("Is this student eligible under the current university policy?");
    setResult(null);
    setError("");
  }

  const decisionTone =
    result?.decision === "eligible" ? "good" :
    result?.decision === "ineligible" ? "bad" : "warn";

  async function runCounterfactual() {
    setSimulationError("");
    setSimulationResult(null);
    setBaselineResult(null);

    let originalDocuments;
    try {
      originalDocuments = JSON.parse(documentsText);
      if (!Array.isArray(originalDocuments) || originalDocuments.length === 0) {
        throw new Error("Documents must be a non-empty JSON array.");
      }
    } catch (err) {
      setSimulationError("Invalid source documents: " + err.message);
      return;
    }

    const academic = originalDocuments.find(d =>
      d.document_type?.toLowerCase().includes("academic") ||
      d.document_type?.toLowerCase().includes("cgpa")
    );

    const backlog = originalDocuments.find(d =>
      d.document_type?.toLowerCase().includes("backlog") ||
      d.document_type?.toLowerCase().includes("arrear")
    );

    if (!academic || !backlog) {
      setSimulationError("The source documents must include an academic record and a backlog record.");
      return;
    }

    const changedDocuments = originalDocuments.map(doc => {
      if (doc.id === academic.id) {
        return {
          ...doc,
          cgpa: Number(counterfactualCGPA),
          text: `Official student academic record. CGPA is ${Number(counterfactualCGPA).toFixed(2)}.`
        };
      }

      if (doc.id === backlog.id) {
        return {
          ...doc,
          active_backlogs: Number(counterfactualBacklogs),
          text: `Official record confirms ${Number(counterfactualBacklogs)} active backlog(s).`
        };
      }

      return doc;
    });

    const submitCase = async (documents) => {
      const response = await fetch(`${import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}/api/context-war`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          case_id: caseId,
          question,
          documents
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "The decision engine returned an error.");
      }
      return data;
    };

    setSimulationLoading(true);
    try {
      const baseline = await submitCase(originalDocuments);
      const simulated = await submitCase(changedDocuments);

      setBaselineResult(baseline);
      setSimulationResult(simulated);

      recordHistory(
        baseline,
        "Simulation baseline",
        `Original scenario: CGPA ${counterfactualCGPA}, ${counterfactualBacklogs} active backlogs.`
      );

      recordHistory(
        simulated,
        "Counterfactual simulation",
        `Modified scenario: CGPA ${counterfactualCGPA}, ${counterfactualBacklogs} active backlogs.`
      );
    } catch (err) {
      setSimulationError(err.message || "Unable to connect to the decision engine.");
    } finally {
      setSimulationLoading(false);
    }
  }
  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><Shield size={23} /></div>
          <div className="brand-copy">
            <strong>PROOF<span>//</span>ZERO</strong>
            <small>EVIDENCE INTELLIGENCE</small>
          </div>
        </div>

        <div className="side-label">COMMAND MODULES</div>
        <nav className="nav-list">
          {navigation.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${active === item.id ? "active" : ""}`}
                onClick={() => { setActive(item.id); setMenuOpen(false); }}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {active === item.id && <span className="nav-active-dot" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="side-label">SYSTEM</div>
          <button
            className={`nav-item ${active === "settings" ? "active" : ""}`}
            onClick={() => { setActive("settings"); setMenuOpen(false); }}
          >
            <Settings size={18} /><span>Settings</span>
          </button>
          <div className="operator-card">
            <div className="operator-avatar">PZ</div>
            <div><strong>OPERATOR</strong><small>Local workspace</small></div>
            <span className="online-dot" />
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
              <Menu size={20} />
            </button>
            <span className="breadcrumb-muted">PROOF//ZERO</span>
            <ChevronRight size={14} />
            <span>{activeLabel}</span>
          </div>
          <div className="topbar-right">
            <div className="connection"><span className="online-dot" /> LOCAL INSTANCE</div>
            <button className="icon-button" aria-label="Notifications"><Bell size={17} /></button>
            <div className="top-avatar">PZ</div>
          </div>
        </header>

        <div className="content">
          {active === "overview" && (
            <>
              <section className="hero-heading">
                <div>
                  <div className="eyebrow"><span className="cyan-dot" /> EVIDENCE INTELLIGENCE SYSTEM / BUILD 01.26</div>
                  <h1>THE TRUTH IS<br /><span>IN THE EVIDENCE.</span></h1>
                  <p>An adversarial engine for decisions that cannot afford to be wrong.</p>
                </div>
                <div className="directive-card">
                  <small>CORE DIRECTIVE</small>
                  <strong>VERIFY</strong>
                  <strong className="directive-cyan">EVERYTHING.</strong>
                  <span>NO ASSUMPTIONS / NO BLIND TRUST</span>
                  <div className="directive-corner" />
                </div>
              </section>

              <section className="execute-bar">
                <div className="execute-icon"><Command size={21} /></div>
                <div className="execute-label">EXECUTE</div>
                <input
                  value={caseId}
                  onChange={e => setCaseId(e.target.value)}
                  placeholder="Enter a case ID..."
                  onKeyDown={e => e.key === "Enter" && openInvestigation(caseId)}
                />
                <button className="initialize-button" onClick={() => openInvestigation(caseId)}>
                  INITIALIZE <ArrowUpRight size={17} />
                </button>
              </section>

              <section className="section-block">
                <div className="section-heading">
                  <span>01 / SYSTEM TELEMETRY</span>
                  <div className="monitoring"><span className="online-dot" /> LOCAL WORKSPACE</div>
                </div>
                <div className="stats-grid">
                  <div className="stat-card stat-cyan">
                    <div className="stat-top"><span>ANALYSES EXECUTED</span><ScanSearch size={18} /></div>
                    <div className="stat-number">--</div>
                    <div className="stat-foot">LIVE COUNTER NOT CONNECTED</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-top"><span>EVIDENCE RECORDS</span><FileText size={18} /></div>
                    <div className="stat-number">--</div>
                    <div className="stat-foot">AWAITING LIVE ANALYSIS</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-top"><span>TEST INTEGRITY</span><CheckCircle2 size={18} /></div>
                    <div className="stat-number">6<span>/6</span></div>
                    <div className="stat-foot">BACKEND TESTS PASSED</div>
                    <div className="integrity-track"><i /></div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-top"><span>ENGINE STATUS</span><Activity size={18} /></div>
                    <div className="engine-status"><i /> FASTAPI CORE</div>
                    <div className="stat-foot">LOCAL API · PORT 8000</div>
                  </div>
                </div>
              </section>

              <section className="section-block feed-section">
                <div className="section-heading"><span>02 / COMMAND CENTRE</span></div>
                <div className="lower-grid">
                  <div className="panel activity-panel">
                    <div className="panel-heading"><span><i className="online-dot" /> START AN INVESTIGATION</span></div>
                    <p className="panel-description">Submit policy and case records to the deterministic decision engine.</p>
                    <button className="initialize-button" onClick={() => openInvestigation("CASE-001")}>
                      OPEN INVESTIGATION <ArrowUpRight size={17} />
                    </button>
                  </div>
                  <div className="panel modules-panel">
                    <div className="panel-heading"><span><Activity size={15} /> CORE MODULES</span></div>
                    {["Policy resolver", "Decision engine", "Evidence selector", "Evidence graph"].map((name, i) => (
                      <div className="module-row" key={name}>
                        <span>{String(i + 1).padStart(2, "0")}</span><strong>{name}</strong><b>READY</b>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}

          {active === "investigate" && (
            <section className="workspace-page">
              <div className="page-intro">
                <div className="eyebrow"><span className="cyan-dot" /> MODULE 01 / CONTEXT WAR</div>
                <h1>CASE <span>INVESTIGATION.</span></h1>
                <p>Submit source records. Let the deterministic engine evaluate the evidence.</p>
              </div>

              <div className="investigation-grid">
                <div className="panel investigation-form">
                  <div className="panel-heading">
                    <span><Braces size={16} /> CASE INPUT</span>
                    <small>POST /api/context-war</small>
                  </div>

                  <label className="field-label">CASE IDENTIFIER</label>
                  <input className="pz-input" value={caseId} onChange={e => setCaseId(e.target.value)} placeholder="e.g. CASE-001" />

                  <label className="field-label">DECISION QUESTION</label>
                  <textarea className="pz-textarea question-area" value={question} onChange={e => setQuestion(e.target.value)} />

                  <div className="field-heading">
                    <label className="field-label">SOURCE DOCUMENTS · JSON</label>
                    <button className="small-action" onClick={resetForm}><RotateCcw size={13} /> RESET SAMPLE</button>
                  </div>
                  <textarea
                    className="pz-textarea json-editor"
                    spellCheck="false"
                    value={documentsText}
                    onChange={e => setDocumentsText(e.target.value)}
                  />

                  <div className="form-hint"><Database size={14} /> Sample records are provided. Edit values or replace them with your own documents.</div>

                  {error && <div className="error-message"><AlertTriangle size={16} /> {error}</div>}

                  <button className="run-analysis-button" onClick={runAnalysis} disabled={loading}>
                    {loading ? "ANALYSING..." : "RUN EVIDENCE ANALYSIS"}
                    {!loading && <Play size={17} />}
                  </button>
                </div>

                <div className="panel result-panel">
                  <div className="panel-heading">
                    <span><Activity size={16} /> DECISION OUTPUT</span>
                    <small>{result ? "ANALYSIS COMPLETE" : "AWAITING INPUT"}</small>
                  </div>

                  {!result && !loading && (
                    <div className="empty-result">
                      <div className="empty-result-icon"><ScanSearch size={30} /></div>
                      <h3>NO DECISION GENERATED</h3>
                      <p>Submit a case to inspect its decision, supporting evidence and proof graph.</p>
                    </div>
                  )}

                  {loading && <div className="empty-result"><div className="loading-pulse" /><h3>ANALYSING EVIDENCE</h3><p>Contacting the deterministic decision engine...</p></div>}

                  {result && (
                    <div className="result-content">
                      <div className={`decision-banner ${decisionTone}`}>
                        <small>FINAL DECISION</small>
                        <strong>{result.decision.replaceAll("_", " ").toUpperCase()}</strong>
                        <span>CASE / {result.case_id}</span>
                      </div>

                      <div className="result-section-title">ENGINE EXPLANATION</div>
                      <p className="result-explanation">{result.explanation || "No explanation supplied."}</p>

                      <div className="result-section-title">SELECTED EVIDENCE <span>{result.evidence?.length || 0} RECORDS</span></div>
                      <div className="evidence-list">
                        {(result.evidence || []).map((id, index) => (
                          <div className="evidence-item" key={id}>
                            <span>{String(index + 1).padStart(2, "0")}</span>
                            <FileText size={16} />
                            <strong>{id}</strong>
                            <CheckCircle2 size={15} className="evidence-check" />
                          </div>
                        ))}
                      </div>

                      {result.evidence_graph && (
                        <>
                          <div className="result-section-title">PROOF GRAPH <span>{result.evidence_graph.nodes?.length || 0} NODES</span></div>
                          <div className="graph-preview">
                            {(result.evidence_graph.nodes || []).map(node => (
                              <div className={`graph-node ${node.type === "decision" ? "graph-final" : ""}`} key={node.id}>
                                <span>{node.type === "decision" ? "CONCLUSION" : node.role}</span>
                                <strong>{node.id}</strong>
                              </div>
                            ))}
                          </div>
                          <div className="graph-edge-count">{result.evidence_graph.edges?.length || 0} SUPPORT RELATIONSHIPS ESTABLISHED</div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {active === "evidence" && (
            <section className="workspace-page">
              <div className="page-intro">
                <div className="eyebrow"><span className="cyan-dot" /> MODULE 02 / PROOF STRUCTURE</div>
                <h1>EVIDENCE <span>GRAPH.</span></h1>
                <p>Explore how individual source records support the final decision.</p>
              </div>

              {!result?.evidence_graph ? (
                <div className="panel placeholder-panel">
                  <Network size={30} />
                  <h2>NO PROOF GRAPH AVAILABLE</h2>
                  <p>Run an investigation first. The graph will be generated from the actual backend response.</p>
                  <button className="initialize-button" onClick={() => setActive("investigate")}>
                    OPEN INVESTIGATE <ArrowUpRight size={16} />
                  </button>
                </div>
              ) : (
                <div className="panel graph-workspace">
                  <div className="panel-heading">
                    <span><Network size={16} /> LIVE PROOF STRUCTURE</span>
                    <small>CASE / {result.case_id}</small>
                  </div>

                  <div className="graph-legend">
                    <span><i className="legend-source" /> SOURCE RECORD</span>
                    <span><i className="legend-final" /> FINAL DECISION</span>
                    <span>{result.evidence_graph.edges?.length || 0} SUPPORT LINKS</span>
                  </div>

                  <div className="visual-graph">
                    <div className="graph-column">
                      <div className="graph-column-label">01 / SOURCE EVIDENCE</div>
                      {(result.evidence_graph.nodes || []).filter(node => node.id !== "FINAL_DECISION").map((node, index) => (
                        <button
                          key={node.id}
                          className={`visual-node source-node ${selectedGraphNode?.id === node.id ? "node-selected" : ""}`}
                          onClick={() => setSelectedGraphNode(node)}
                        >
                          <span className="visual-node-index">{String(index + 1).padStart(2, "0")}</span>
                          <span className="visual-node-copy">
                            <small>{node.role?.replaceAll("_", " ")}</small>
                            <strong>{node.id}</strong>
                          </span>
                          <FileText size={18} />
                        </button>
                      ))}
                    </div>

                    <div className="graph-connectors">
                      {(result.evidence_graph.edges || []).map((edge, index) => (
                        <div className="connector-row" key={`${edge.source}-${index}`}>
                          <span />
                          <i />
                        </div>
                      ))}
                    </div>

                    <div className="graph-column final-column">
                      <div className="graph-column-label">02 / CONCLUSION</div>
                      {(result.evidence_graph.nodes || []).filter(node => node.id === "FINAL_DECISION").map(node => (
                        <button
                          key={node.id}
                          className={`visual-node final-node ${selectedGraphNode?.id === node.id ? "node-selected" : ""}`}
                          onClick={() => setSelectedGraphNode(node)}
                        >
                          <Shield size={21} />
                          <span className="visual-node-copy">
                            <small>VERIFIED OUTCOME</small>
                            <strong>{result.decision.replaceAll("_", " ").toUpperCase()}</strong>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="graph-detail">
                    <div className="graph-detail-heading">
                      <span>NODE INSPECTOR</span>
                      <small>{selectedGraphNode ? "NODE SELECTED" : "SELECT A NODE"}</small>
                    </div>
                    {selectedGraphNode ? (
                      <>
                        <h3>{selectedGraphNode.id}</h3>
                        <div className="graph-detail-role">{selectedGraphNode.role?.replaceAll("_", " ")}</div>
                        <p>{selectedGraphNode.description || "No document description supplied."}</p>
                      </>
                    ) : (
                      <p>Click any node in the graph to inspect its role and source description.</p>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {active === "counterfactual" && (
            <section className="workspace-page">
              <div className="page-intro">
                <div className="eyebrow"><span className="cyan-dot" /> MODULE 03 / WHAT-IF ANALYSIS</div>
                <h1>COUNTER<span>FACTUAL.</span></h1>
                <p>Change one or more facts. Re-evaluate the evidence. Observe whether the decision changes.</p>
              </div>

              <div className="panel cf-panel">
                <div className="panel-heading">
                  <span><GitBranch size={16} /> SIMULATION PARAMETERS</span>
                  <small>LIVE ENGINE / FASTAPI</small>
                </div>

                <div className="cf-controls">
                  <div className="cf-control">
                    <label>STUDENT CGPA</label>
                    <div className="cf-value">{Number(counterfactualCGPA).toFixed(2)}</div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      step="0.1"
                      value={counterfactualCGPA}
                      onChange={e => {
                        setCounterfactualCGPA(Number(e.target.value));
                        setSimulationResult(null);
                      }}
                    />
                    <div className="cf-range-labels"><span>0.0</span><span>10.0</span></div>
                  </div>

                  <div className="cf-control">
                    <label>ACTIVE BACKLOGS</label>
                    <div className="cf-value">{counterfactualBacklogs}</div>
                    <input
                      type="range"
                      min="0"
                      max="5"
                      step="1"
                      value={counterfactualBacklogs}
                      onChange={e => {
                        setCounterfactualBacklogs(Number(e.target.value));
                        setSimulationResult(null);
                      }}
                    />
                    <div className="cf-range-labels"><span>0</span><span>5+</span></div>
                  </div>
                </div>

                <div className="cf-baseline-note">
                  <Activity size={15} />
                  Original sample: CGPA 8.2 / 0 active backlogs. Adjust the sliders to test a different scenario.
                </div>

                {simulationError && <div className="error-message"><AlertTriangle size={16} /> {simulationError}</div>}

                <button
                  className="initialize-button cf-run-button"
                  disabled={simulationLoading}
                  onClick={runCounterfactual}
                >
                  {simulationLoading ? "RUNNING SIMULATION..." : "RUN COUNTERFACTUAL SIMULATION"}
                  <ArrowUpRight size={16} />
                </button>
              </div>

              {baselineResult && simulationResult && (
                <div className="cf-results">
                  <div className="panel-heading">
                    <span><Shield size={16} /> DECISION COMPARISON</span>
                    <small>CASE / {caseId}</small>
                  </div>

                  <div className="cf-comparison">
                    <div className={`cf-result-card ${baselineResult.decision === "eligible" ? "cf-good" : baselineResult.decision === "ineligible" ? "cf-bad" : "cf-warn"}`}>
                      <small>01 / ORIGINAL DECISION</small>
                      <strong>{baselineResult.decision.replaceAll("_", " ").toUpperCase()}</strong>
                      <p>{baselineResult.explanation}</p>
                      <span>ORIGINAL SOURCE RECORDS</span>
                    </div>

                    <div className="cf-arrow"><ArrowUpRight size={22} /></div>

                    <div className={`cf-result-card ${simulationResult.decision === "eligible" ? "cf-good" : simulationResult.decision === "ineligible" ? "cf-bad" : "cf-warn"}`}>
                      <small>02 / SIMULATED DECISION</small>
                      <strong>{simulationResult.decision.replaceAll("_", " ").toUpperCase()}</strong>
                      <p>{simulationResult.explanation}</p>
                      <span>CGPA {Number(counterfactualCGPA).toFixed(2)} / {counterfactualBacklogs} BACKLOG(S)</span>
                    </div>
                  </div>

                  <div className={`cf-change ${baselineResult.decision === simulationResult.decision ? "cf-unchanged" : "cf-changed"}`}>
                    {baselineResult.decision === simulationResult.decision
                      ? "DECISION UNCHANGED — THE MODIFIED FACTS DID NOT CHANGE THE OUTCOME."
                      : "DECISION FLIPPED — THE MODIFIED FACTS CHANGED THE OUTCOME."}
                  </div>

                  <div className="cf-evidence">
                    <h3>SIMULATED EVIDENCE</h3>
                    <p>Evidence selected by the backend for the simulated decision:</p>
                    <div className="cf-evidence-list">
                      {simulationResult.evidence.map((id, index) => (
                        <span key={id}>{String(index + 1).padStart(2, "0")} / {id}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {active === "history" && (
            <section className="workspace-page">
              <div className="page-intro">
                <div className="eyebrow">
                  <span className="cyan-dot" /> MODULE 04 / AUDIT TRAIL
                </div>
                <h1>DECISION <span>HISTORY.</span></h1>
                <p>A persistent record of investigations and counterfactual decisions.</p>
              </div>

              <div className="history-overview">
                <div className="panel history-stat">
                  <span className="history-stat-label">TOTAL RECORDS</span>
                  <strong>{history.length.toString().padStart(2, "0")}</strong>
                  <small>Stored in this browser</small>
                </div>
                <div className="panel history-stat">
                  <span className="history-stat-label">ELIGIBLE</span>
                  <strong>{history.filter(item => item.decision === "eligible").length.toString().padStart(2, "0")}</strong>
                  <small>Positive decisions</small>
                </div>
                <div className="panel history-stat">
                  <span className="history-stat-label">INELIGIBLE</span>
                  <strong>{history.filter(item => item.decision === "ineligible").length.toString().padStart(2, "0")}</strong>
                  <small>Negative decisions</small>
                </div>
                <div className="panel history-stat">
                  <span className="history-stat-label">INSUFFICIENT</span>
                  <strong>{history.filter(item => item.decision === "insufficient_info").length.toString().padStart(2, "0")}</strong>
                  <small>Incomplete evidence</small>
                </div>
              </div>

              <div className="history-toolbar">
                <div>
                  <h2>AUDIT RECORDS</h2>
                  <p>Every saved decision, newest first.</p>
                </div>
                <button
                  className="history-clear-button"
                  disabled={history.length === 0}
                  onClick={() => {
                    if (window.confirm("Delete all saved decision history? This cannot be undone.")) {
                      localStorage.removeItem("proofzero-history");
                      setHistory([]);
                      setSelectedHistory(null);
                    }
                  }}
                >
                  <RotateCcw size={15} /> CLEAR HISTORY
                </button>
              </div>

              <div className="history-filters">
                {[
                  { id: "all", label: "ALL RECORDS" },
                  { id: "eligible", label: "ELIGIBLE" },
                  { id: "ineligible", label: "INELIGIBLE" },
                  { id: "insufficient_info", label: "INSUFFICIENT" }
                ].map(filter => (
                  <button
                    key={filter.id}
                    className={historyFilter === filter.id ? "history-filter active" : "history-filter"}
                    onClick={() => setHistoryFilter(filter.id)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>

              <div className="history-records">
                {history.filter(item =>
                  historyFilter === "all" || item.decision === historyFilter
                ).length === 0 ? (
                  <div className="panel placeholder-panel">
                    <History size={30} />
                    <h2>NO DECISION RECORDS</h2>
                    <p>
                      {history.length === 0
                        ? "Run an investigation or counterfactual simulation to create your first audit record."
                        : "No records match the selected decision filter."}
                    </p>
                    <button
                      className="initialize-button"
                      onClick={() => setActive("investigate")}
                    >
                      OPEN INVESTIGATE <ArrowUpRight size={16} />
                    </button>
                  </div>
                ) : (
                  history
                    .filter(item => historyFilter === "all" || item.decision === historyFilter)
                    .map((item, index) => (
                      <div
                        className={`panel history-record ${selectedHistory?.id === item.id ? "history-record-selected" : ""}`}
                        key={item.id}
                      >
                        <button
                          className="history-record-main"
                          onClick={() => setSelectedHistory(
                            selectedHistory?.id === item.id ? null : item
                          )}
                        >
                          <div className="history-record-index">
                            {String(index + 1).padStart(2, "0")}
                          </div>
                          <div className="history-record-info">
                            <strong>{item.case_id}</strong>
                            <span>{item.type}</span>
                            <small>{new Date(item.timestamp).toLocaleString()}</small>
                          </div>
                          <span className={`history-decision history-${item.decision}`}>
                            {item.decision.replace("_", " ").toUpperCase()}
                          </span>
                          <ChevronRight
                            size={18}
                            className={selectedHistory?.id === item.id ? "history-chevron-open" : ""}
                          />
                        </button>

                        {selectedHistory?.id === item.id && (
                          <div className="history-record-details">
                            <div className="history-detail-section">
                              <span>EXPLANATION</span>
                              <p>{item.explanation || "No explanation recorded."}</p>
                            </div>
                            {item.details && (
                              <div className="history-detail-section">
                                <span>SCENARIO DETAILS</span>
                                <p>{item.details}</p>
                              </div>
                            )}
                            <div className="history-detail-section">
                              <span>SELECTED EVIDENCE</span>
                              <div className="history-evidence-list">
                                {(item.evidence || []).map(id => (
                                  <span key={id}><FileText size={13} /> {id}</span>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                )}
              </div>
            </section>
          )}
          {active === "settings" && (
            <section className="workspace-page">
              <div className="page-intro">
                <div className="eyebrow"><span className="cyan-dot" /> SYSTEM CONFIGURATION</div>
                <h1>ENGINE <span>SETTINGS.</span></h1>
                <p>Local service configuration.</p>
              </div>
              <div className="panel placeholder-panel">
                <Settings size={30} />
                <h2>BACKEND ENDPOINT</h2>
                <p>{import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"}</p>
                <p>API route: POST /api/context-war</p>
                <p>Start FastAPI separately before running an investigation.</p>
              </div>
            </section>
          )}

          <footer className="footer">
            <span>PROOF//ZERO <b>·</b> DON'T TRUST THE ANSWER. VERIFY THE PROOF.</span>
            <span>LOCAL INSTANCE / BUILD 01.26</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;






