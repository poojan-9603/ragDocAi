import React from "react";
import axios from "axios";

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export default function ChatPanel({ docId }) {
  const [question, setQuestion] = React.useState("");
  const [topK, setTopK] = React.useState(5);
  const [loading, setLoading] = React.useState(false);

  const [answer, setAnswer] = React.useState("");
  const [sources, setSources] = React.useState([]);
  const [lowConfidence, setLowConfidence] = React.useState(false);
  const [meta, setMeta] = React.useState(null);
  const [error, setError] = React.useState("");

  const bottomRef = React.useRef(null);

  const ask = async () => {
    if (!docId) return alert("Upload a document or paste a docId first.");
    if (!question.trim()) return alert("Type a question first.");

    setLoading(true);
    setError("");
    setAnswer("");
    setSources([]);
    setLowConfidence(false);
    setMeta(null);

    try {
      const r = await axios.post(`${API}/chat/${docId}`, {
        question: question.trim(),
        topK: Number(topK) || 5,
      });

      setAnswer(r.data.answer || "");
      setSources(r.data.sources || []);
      setLowConfidence(Boolean(r.data.lowConfidence));
      setMeta({
        topK: r.data.topK,
        topScore: r.data.topScore,
        minRequiredScore: r.data.minRequiredScore,
      });
    } catch (e) {
      setError(e?.response?.data?.error || e.message || "Chat failed");
    } finally {
      setLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      ask();
    }
  };

  const prettyScore = (v) => (typeof v === "number" ? v.toFixed(3) : "—");

  return (
    <div className="chat-wrap">
      <div className="chat-card">
        <div className="chat-header">
          <div>
            <div className="chat-title">2) Ask Questions</div>
            <div className="chat-subtitle">
              Answers are grounded in the uploaded document (with chunk evidence).
            </div>
          </div>

          <div className="chat-pill">
            <span className="dot" />
            <span className="pill-text">docId:</span>
            <span className="pill-mono">{docId || "—"}</span>
          </div>
        </div>

        <div className="chat-input-row">
          <textarea
            className="chat-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask something like: Who is Harry Potter?  (Ctrl/⌘ + Enter to send)"
            rows={3}
            disabled={loading}
          />

          <div className="chat-side">
            <div className="topk-box">
              <div className="topk-label">Top K</div>
              <input
                className="topk-input"
                value={topK}
                onChange={(e) => setTopK(e.target.value)}
                type="number"
                min={1}
                max={12}
                disabled={loading}
              />
              <div className="topk-help">1–12</div>
            </div>

            <button className="chat-btn primary" onClick={ask} disabled={loading || !docId}>
              {loading ? (
                <span className="spinner" aria-hidden />
              ) : (
                <span aria-hidden>✨</span>
              )}
              {loading ? "Thinking…" : "Ask"}
            </button>

            <div className="hint-small">
              <span className="kbd">Ctrl</span>+<span className="kbd">Enter</span>
            </div>
          </div>
        </div>

        {error ? (
          <div className="alert alert-error">
            <strong>Request failed.</strong> <span>{error}</span>
          </div>
        ) : null}

        {/* Answer area */}
        {(answer || lowConfidence || sources.length > 0) && (
          <div className="result-area">
            {lowConfidence ? (
              <div className="alert alert-warn">
                <strong>Not enough evidence in the document.</strong>{" "}
                <span>
                  The system is being careful and will not guess.
                </span>
              </div>
            ) : null}

            <div className="answer-card">
              <div className="answer-title">Answer</div>
              <div className="answer-text">{answer || "—"}</div>

              {meta ? (
                <div className="answer-meta">
                  <div><strong>Retrieved:</strong> {meta.topK ?? "—"} chunks</div>
                  <div><strong>Top score:</strong> {prettyScore(meta.topScore)}</div>
                  <div><strong>Min required:</strong> {prettyScore(meta.minRequiredScore)}</div>
                </div>
              ) : null}
            </div>

            {/* Evidence */}
            <div className="evidence-card">
              <div className="evidence-title">Evidence from document</div>

              {sources.length === 0 ? (
                <div className="muted">No sources returned.</div>
              ) : (
                <div className="evidence-list">
                  {sources.map((s, idx) => (
                    <details className="ev-item" key={`${s.chunkIndex}-${idx}`}>
                      <summary className="ev-summary">
                        <div className="ev-left">
                          <span className="ev-chip">chunk {s.chunkIndex}</span>
                          <span className="ev-score">score {prettyScore(s.score)}</span>
                        </div>
                        <span className="ev-expand">view</span>
                      </summary>

                      <div className="ev-body">
                        <div className="ev-preview">{s.preview}</div>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
