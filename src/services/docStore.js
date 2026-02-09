// src/services/docStore.js
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { isS3Enabled, makeKey, putJson, putBinary, getJson } from "./s3Client.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(process.cwd(), "data");

// ensure data dir exists locally (for fallback)
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

function docJsonPath(docId) {
  return path.join(dataDir, `${docId}.json`);
}

function embJsonPath(docId) {
  return path.join(dataDir, `${docId}.embeddings.json`);
}

function docJsonKey(docId) {
  return makeKey(`${docId}.json`);
}

function embJsonKey(docId) {
  return makeKey(`${docId}.embeddings.json`);
}

function pdfKey(docId) {
  return makeKey(`${docId}.pdf`);
}

// ---------- Document JSON (chunks) ----------

export async function saveDocJson(docId, payload) {
  if (isS3Enabled()) {
    const key = docJsonKey(docId);
    await putJson(key, payload);
  } else {
    fs.writeFileSync(docJsonPath(docId), JSON.stringify(payload, null, 2), "utf-8");
  }
}

export async function loadDocJson(docId) {
  if (isS3Enabled()) {
    try {
      const key = docJsonKey(docId);
      return await getJson(key);
    } catch (err) {
      console.warn("[docStore] S3 docJson not found for", docId, err.message);
    }
  }
  const p = docJsonPath(docId);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch (e) {
    console.error("[docStore] Failed to read local docJson", p, e);
    return null;
  }
}

// ---------- Embeddings JSON ----------

export async function saveEmbeddings(docId, payload) {
  if (isS3Enabled()) {
    const key = embJsonKey(docId);
    await putJson(key, payload);
  } else {
    fs.writeFileSync(embJsonPath(docId), JSON.stringify(payload, null, 2), "utf-8");
  }
}

export async function loadEmbeddings(docId) {
  if (isS3Enabled()) {
    try {
      const key = embJsonKey(docId);
      return await getJson(key);
    } catch (err) {
      console.warn("[docStore] S3 embeddings not found for", docId, err.message);
    }
  }
  const p = embJsonPath(docId);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, "utf-8"));
  } catch (e) {
    console.error("[docStore] Failed to read local embeddings", p, e);
    return null;
  }
}

// ---------- PDF (optional) ----------

export async function savePdf(docId, buffer) {
  if (isS3Enabled()) {
    const key = pdfKey(docId);
    await putBinary(key, buffer, "application/pdf");
  } else {
    // For local dev, you can optionally persist PDFs if you want
    const pdfPath = path.join(dataDir, `${docId}.pdf`);
    fs.writeFileSync(pdfPath, buffer);
  }
}
