import express from "express";
import fs from "fs";
import path from "path";
import { openai } from "../services/openaiClient.js";

const router = express.Router();
const EMBEDDING_MODEL = "text-embedding-3-large";

// Cosine similarity (pure JS)
function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

router.post("/query/:docId", async (req, res) => {
  try {
    const { docId } = req.params;
    const { question, topK = 5 } = req.body || {};

    if (!question || typeof question !== "string") {
      return res.status(400).json({ error: "Missing 'question' (string) in JSON body" });
    }

    const filePath = path.join(path.resolve(), "data", `${docId}.embeddings.json`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Embeddings file not found for docId" });
    }

    const raw = fs.readFileSync(filePath, "utf8");
    const store = JSON.parse(raw);

    const items = store.items || [];
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "No embeddings in file" });
    }

    // Embed the question
    const q = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: question,
    });
    const qVec = q.data?.[0]?.embedding;
    if (!qVec) throw new Error("Failed to create query embedding");

    // Score all chunks
    const scored = items.map((it) => {
      const score = cosineSimilarity(qVec, it.embedding);
      return {
        chunkIndex: it.chunkIndex,
        score,
        text: it.text,
      };
    });

    // Sort by score desc and take topK
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.max(1, Math.min(topK, 20))); // clamp 1..20

    return res.json({
      docId,
      question,
      topK: top.length,
      results: top,
    });
  } catch (err) {
    console.error("Query error:", err);
    return res.status(500).json({ error: "Query failed", details: String(err) });
  }
});

export default router;
