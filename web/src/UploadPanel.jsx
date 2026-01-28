import React from "react";
import axios from "axios";

const API = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export default function UploadPanel({ onDocId }) {
  const [file, setFile] = React.useState(null);
  const [status, setStatus] = React.useState("");
  const [docId, setDocId] = React.useState("");
  const [hasEmbeddings, setHasEmbeddings] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);

  const refreshStatus = async (id) => {
    if (!id) return;
    try {
      const r = await axios.get(`${API}/status/${id}`);
      setHasEmbeddings(Boolean(r.data.hasEmbeddings));
    } catch {
      setHasEmbeddings(false);
    }
  };

  const animateProgress = (target = 85) => {
    setProgress(10);
    let p = 10;
    const t = setInterval(() => {
      p = Math.min(target, p + Math.ceil(Math.random() * 10));
      setProgress(p);
      if (p >= target) clearInterval(t);
    }, 220);
    return t;
  };

  const upload = async () => {
    if (!file) return alert("Select a PDF first");
    setLoading(true);
    setStatus("Uploading PDF…");
    const timer = animateProgress(45);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await axios.post(`${API}/upload`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const id = r.data.docId;
      setDocId(id);
      onDocId(id);

      setProgress(65);
      setStatus("Uploaded ✅ Now create embeddings.");
      await refreshStatus(id);
    } catch (e) {
      setProgress(0);
      setStatus("Upload failed: " + (e?.response?.data?.error || e.message));
    } finally {
      clearInterval(timer);
      setLoading(false);
      setTimeout(() => setProgress(0), 700);
    }
  };

  const doEmbed = async () => {
    if (!docId) return alert("Upload first or paste a docId below");
    setLoading(true);
    setStatus("Creating embeddings…");
    const timer = animateProgress(92);

    try {
      const r = await axios.post(`${API}/embed/${docId}`);
      setProgress(100);
      setStatus(`Embeddings ready ✅ (${r.data.chunkCount} chunks)`);
      await refreshStatus(docId);
      onDocId(docId);
    } catch (e) {
      setProgress(0);
      setStatus("Embed failed: " + (e?.response?.data?.error || e.message));
    } finally {
      clearInterval(timer);
      setLoading(false);
      setTimeout(() => setProgress(0), 700);
    }
  };

  const useDocId = async () => {
    if (!docId) return alert("Paste a docId first");
    setStatus(`Using existing docId: ${docId}`);
    onDocId(docId);
    await refreshStatus(docId);
  };

  const onDrop = (ev) => {
    ev.preventDefault();
    const f = ev.dataTransfer?.files?.[0];
    if (f) setFile(f);
  };

  const formatBytes = (bytes) => {
    if (!bytes) return "";
    const units = ["B", "KB", "MB", "GB"];
    let u = 0;
    let n = bytes;
    while (n >= 1024 && u < units.length - 1) {
      n /= 1024;
      u++;
    }
    return `${n.toFixed(1)} ${units[u]}`;
  };

  return (
    <div className="up-card">
      <div className="up-top">
        <div>
          <div className="up-title">1) Upload / Choose Document</div>
          <div className="up-subtitle">Upload a PDF, or reuse an existing docId</div>
        </div>

        <div className="up-badges">
          <span className={`up-badge ${docId ? "ok" : "muted"}`}>
            {docId ? "docId set" : "no docId"}
          </span>
          <span className={`up-badge ${docId ? (hasEmbeddings ? "ready" : "warn") : "muted"}`}>
            {docId ? (hasEmbeddings ? "embeddings ready" : "embeddings missing") : "embeddings —"}
          </span>
        </div>
      </div>

      {/* Upload area */}
      <div
        className="up-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
        onClick={() => document.getElementById("up-file").click()}
        role="button"
        tabIndex={0}
      >
        <input
          id="up-file"
          type="file"
          accept="application/pdf"
          style={{ display: "none" }}
          onChange={(e) => setFile(e.target.files?.[0])}
        />

        <div className="up-drop-inner">
          <div className="up-drop-icon">📄</div>
          <div className="up-drop-text">
            {file ? (
              <>
                <div className="up-file-name">{file.name}</div>
                <div className="up-file-meta">{formatBytes(file.size)} • click to change</div>
              </>
            ) : (
              <>
                <div className="up-hint">Drag & drop a PDF here, or click to select</div>
                <div className="up-hint-sub">Tip: use smaller PDFs for faster indexing</div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="up-actions">
        <button className="up-btn primary" onClick={upload} disabled={!file || loading}>
          {loading ? "Working…" : "Upload PDF"}
        </button>

        <div className="up-spacer" />

        <div className="up-status">
          {status ? <span className="up-status-text">{status}</span> : <span className="up-status-muted">No action yet.</span>}
          {progress > 0 ? (
            <div className="up-progress">
              <div className="up-progress-bar" style={{ width: `${progress}%` }} />
            </div>
          ) : null}
        </div>
      </div>

      {/* Divider */}
      <div className="up-divider">
        <span>OR</span>
      </div>

      {/* docId area */}
      <div className="up-docid">
        <div className="up-label">Use existing docId</div>
        <div className="up-row">
          <input
            className="up-input"
            value={docId}
            onChange={(e) => setDocId(e.target.value)}
            placeholder="e.g. 1769393018590-cs_505_book-1-70.pdf"
          />
          <button className="up-btn ghost" onClick={useDocId} disabled={loading || !docId}>
            Use docId
          </button>
          <button className="up-btn secondary" onClick={doEmbed} disabled={loading || !docId || hasEmbeddings}>
            {hasEmbeddings ? "Embeddings Ready" : "Create Embeddings"}
          </button>
        </div>

        <div className="up-meta">
          <div><strong>Current docId:</strong> {docId || "—"}</div>
          <div>
            <strong>Embeddings:</strong>{" "}
            {docId ? (hasEmbeddings ? "✅ ready" : "❌ not created yet") : "—"}
          </div>
        </div>
      </div>
    </div>
  );
}
