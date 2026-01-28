// src/routes/embed.js
import express from "express";
import fs from "fs";
import path from "path";
import { openai } from "../services/openaiClient.js";

const router = express.Router();

// Config
const EMBEDDING_MODEL = "text-embedding-3-large"; // high-quality. Use -small to reduce cost.
const BATCH_SIZE = 100; // safe default, tune later

// Simple exponential backoff for transient errors
async function backoffRetry(fn, retries = 5, delay = 500) {
  try {
    return await fn();
  } catch (err) {
    if (retries <= 0) throw err;
    await new Promise((r) => setTimeout(r, delay));
    return backoffRetry(fn, retries - 1, Math.min(delay * 2, 5000));
  }
}

router.post("/embed/:docId", async (req, res) => {
  try {
    const { docId } = req.params;
const filePath = path.join(path.resolve(), "data", `${docId}.json`);
console.log("Looking for:", filePath);


    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "docId not found" });
    }

    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    const chunks = parsed.chunks || [];

    if (!Array.isArray(chunks) || chunks.length === 0) {
      return res.status(400).json({ error: "No chunks found in doc file" });
    }

    const out = {
      docId,
      model: EMBEDDING_MODEL,
      createdAt: new Date().toISOString(),
      items: [],
      chunkCount: chunks.length,
    };

    // Batch loop
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);

      // Prepare inputs; you can strip or shorten chunk text if needed
      const inputs = batch.map((c) => c);

      // Make request with retry/backoff
      const response = await backoffRetry(() =>
        openai.embeddings.create({
          model: EMBEDDING_MODEL,
          input: inputs,
        })
      );

      // response.data is an array aligned with inputs
      if (!response?.data || !Array.isArray(response.data)) {
        throw new Error("Unexpected embeddings response format");
      }

      response.data.forEach((item, idx) => {
        const chunkIndex = i + idx;
        out.items.push({
          chunkIndex,
          text: chunks[chunkIndex], // keep text for debugging; remove later in prod
          embedding: item.embedding,
          metadata: {
            docId,
            // you can include page or offsets if you extracted them earlier
          },
        });
      });

      console.log(`Embedded batch ${i}-${i + batch.length - 1}`);
      // small delay to avoid bursting (optional)
      await new Promise((r) => setTimeout(r, 150));
    }

    // Write to disk
    const outPath = path.join(process.cwd(), "data", `${docId}.embeddings.json`);
    fs.writeFileSync(outPath, JSON.stringify(out));
    return res.json({
      status: "ok",
      docId,
      chunkCount: out.chunkCount,
      savedTo: outPath,
    });
  } catch (err) {
    console.error("Embed error:", err);
    return res.status(500).json({ error: "Embedding failed", details: String(err) });
  }
});

export default router;
