import express from "express";
import multer from "multer";
import pdfParse from "pdf-parse";
import fs from "fs";
import { saveDocJson, savePdf } from "../services/docStore.js";

const router = express.Router();
const upload = multer({ dest: "uploads/" });

function chunkText(text, chunkSize, overlap) {
  const clean = text.replace(/\s+/g, " ").trim();
  const chunks = [];
  let start = 0;
  while (start < clean.length) {
    const end = Math.min(start + chunkSize, clean.length);
    const chunk = clean.slice(start, end);
    chunks.push(chunk);
    if (end === clean.length) break;
    start = end - overlap;
    if (start < 0) start = 0;
  }
  return chunks;
}

/**
 * POST /upload
 * Upload a PDF, extract text, chunk it, store doc JSON (S3 or disk), return docId.
 */
router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res
        .status(400)
        .json({ error: "No file uploaded. Use form-data key: file" });
    }

    // Read PDF file from temp upload dir
    const pdfBuffer = fs.readFileSync(req.file.path);

    // Extract text
    const parsed = await pdfParse(pdfBuffer);
    const text = (parsed.text || "").trim();

    if (!text) {
      fs.unlinkSync(req.file.path);
      return res
        .status(400)
        .json({ error: "Could not extract text from PDF." });
    }

    const CHUNK_SIZE = 2000;
    const OVERLAP = 300;
    const chunks = chunkText(text, CHUNK_SIZE, OVERLAP);

    const docId = `${Date.now()}-${req.file.originalname.replace(/\s+/g, "_")}`;

    // Save PDF to S3 (or disk in dev)
    await savePdf(docId, pdfBuffer);

    // Save doc JSON (chunks) to S3 or disk
    await saveDocJson(docId, { docId, chunks });

    // Cleanup temp upload
    fs.unlinkSync(req.file.path);

    return res.json({
      docId,
      filename: req.file.originalname,
      chars: text.length,
      chunk_count: chunks.length,
      chunk_preview: chunks.slice(0, 2),
    });
  } catch (err) {
    console.error("Upload error:", err);
    return res.status(500).json({ error: "Server error", details: String(err) });
  }
});

export default router;
