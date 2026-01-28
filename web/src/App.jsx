import React from "react";
import UploadPanel from "./UploadPanel";
import ChatPanel from "./ChatPanel";

export default function App() {
  const [docId, setDocId] = React.useState(null);

  return (
    <div style={{ fontFamily: "Arial, sans-serif", padding: 20, maxWidth: 900, margin: "0 auto" }}>
      <h1>RAG Demo — Document QA</h1>
      <p style={{ color: "#555" }}>Upload a PDF, create embeddings, then ask questions.</p>

      <UploadPanel onDocId={(id) => setDocId(id)} />

      <hr style={{ margin: "24px 0" }} />

      <ChatPanel docId={docId} />
    </div>
  );
}
