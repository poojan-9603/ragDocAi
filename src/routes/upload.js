import express from "express";
import multer from "multer";
import pdfParse from "pdf-parse";
import fs from "fs";

const router = express.Router();

const upload = multer({ dest: "uploads/" });

/**
 * POST /upload
 * Upload a PDF, extract text, chunk it, return chunks.
 */
router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded. Use form-data key: file" });
    }

    // Read PDF file
    const pdfBuffer = fs.readFileSync(req.file.path);

    // Extract text
    const parsed = await pdfParse(pdfBuffer);
    const text = (parsed.text || "").trim();

    if (!text) {
      return res.status(400).json({ error: "Could not extract text from PDF." });
    }

    // Basic chunking settings (we'll tune later)
    const CHUNK_SIZE = 2000;     // characters (token-based later)
    const OVERLAP = 300;         // characters

    const chunks = chunkText(text, CHUNK_SIZE, OVERLAP);
    const docId = `${Date.now()}-${req.file.originalname.replace(/\s+/g, "_")}`;
fs.writeFileSync(`data/${docId}.json`, JSON.stringify({ docId, chunks }, null, 2));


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
    console.error(err);
    return res.status(500).json({ error: "Server error", details: String(err) });
  }
});

/**
 * Simple sliding-window chunker (character-based for now).
 * Later we'll make it token-aware / semantic.
 */
function chunkText(text, chunkSize, overlap) {
  const clean = text.replace(/\s+/g, " ").trim(); // normalize whitespace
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

export default router;
