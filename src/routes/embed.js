// src/routes/embed.js
import express from "express";
import { openai } from "../services/openaiClient.js";
import { loadDocJson, saveEmbeddings } from "../services/docStore.js";

const router = express.Router();

const EMBEDDING_MODEL = "text-embedding-3-large";

/**
 * POST /embed/:docId
 * Load doc chunks (from S3 or disk), create embeddings, store them (S3 or disk).
 */
router.post("/embed/:docId", async (req, res) => {
  try {
    const { docId } = req.params;

    const doc = await loadDocJson(docId);
    if (!doc) {
      return res.status(404).json({
        error: "Document JSON not found. Upload first.",
      });
    }

    const chunks = doc.chunks || [];
    if (!chunks.length) {
      return res.status(400).json({
        error: "No chunks available for this docId.",
      });
    }

    // Create embeddings in a single batch call
    const embedResp = await openai.embeddings.create({
      model: EMBEDDING_MODEL,
      input: chunks,
    });

    const items = chunks.map((text, idx) => ({
      chunkIndex: idx,
      text,
      embedding: embedResp.data[idx].embedding,
    }));

    const store = { docId, items };

    // Save embeddings store to S3 or disk
    await saveEmbeddings(docId, store);

    return res.json({
      status: "ok",
      docId,
      chunkCount: items.length,
      storedIn: "docStore",
    });
  } catch (err) {
    console.error("Embed error:", err);
    return res.status(500).json({ error: "Embed failed", details: String(err) });
  }
});

export default router;
