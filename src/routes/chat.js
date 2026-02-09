import express from "express";
import { openai } from "../services/openaiClient.js";
import { loadEmbeddings } from "../services/docStore.js";


const router = express.Router();

const EMBEDDING_MODEL = "text-embedding-3-large";
const CHAT_MODEL = "gpt-4o-mini"; // change later if you want

function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}



function minScoreForQuestion(question) {
  const words = (question || "").trim().split(/\s+/).filter(Boolean).length;
  if (words <= 3) return 0.35;   // very short queries like "who is harry"
  if (words <= 8) return 0.42;   // normal questions
  return 0.50;                  // complex questions, require stronger evidence
}

// const MIN_TOP_SCORE = minScoreForQuestion(question); // tune 0.40–0.55

function smartPreview(text, query, window = 240) {
  const t = text || "";
  const q = (query || "").toLowerCase();
  const idx = t.toLowerCase().indexOf(q);
  if (idx === -1) {
    return t.slice(0, window) + (t.length > window ? "..." : "");
  }
  const start = Math.max(0, idx - Math.floor(window / 3));
  const end = Math.min(t.length, start + window);
  return (start > 0 ? "..." : "") + t.slice(start, end) + (end < t.length ? "..." : "");
}

function extractKeywords(q) {
  return (q || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(w => w.length >= 4)
    .filter(w => !["what","is","give","short","definition","theory","about"].includes(w))
    .slice(0, 6);
}






// function loadEmbeddings(docId) {
//   const filePath = path.join(path.resolve(), "data", `${docId}.embeddings.json`);
//   if (!fs.existsSync(filePath)) return null;
//   return JSON.parse(fs.readFileSync(filePath, "utf8"));
// }

async function embedText(text) {
  const resp = await openai.embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  });
  const vec = resp.data?.[0]?.embedding;
  if (!vec) throw new Error("Failed to create embedding");
  return vec;
}

function topKChunks(items, qVec, topK) {
  const scored = items.map((it) => ({
    chunkIndex: it.chunkIndex,
    score: cosineSimilarity(qVec, it.embedding),
    text: it.text,
  }));

  scored.sort((a, b) => b.score - a.score);
  const k = Math.max(1, Math.min(topK ?? 5, 12)); // clamp 1..12
  return scored.slice(0, k);
}

function buildContext(results) {
  // Keep it structured so the model can cite chunk numbers
  return results
    .map(
      (r) =>
        `SOURCE[chunk=${r.chunkIndex} score=${r.score.toFixed(3)}]\n${r.text}`
    )
    .join("\n\n---\n\n");
}







router.post("/chat/:docId", async (req, res) => {
  try {
    const { docId } = req.params;
    const { question, topK = 5 } = req.body || {};

    if (!question || typeof question !== "string") {
      return res.status(400).json({ error: "Missing 'question' (string) in JSON body" });
    }

    const store = await loadEmbeddings(docId);
    if (!store?.items?.length) {
      return res.status(404).json({ error: "Embeddings not found for this docId. Run /embed/:docId first." });
    }

//     // 1) Retrieve
//     const qVec = await embedText(question);
//     const results = topKChunks(store.items, qVec, topK);

//     const MIN_TOP_SCORE = minScoreForQuestion(question);

//     if (!results.length || results[0].score < MIN_TOP_SCORE) {
//   return res.json({
//     docId,
//     question,
//     topK: 0,
//     answer: "I don't know based on the provided document.",
//     sources: [],
//     lowConfidence: true,
//     topScore: results[0]?.score ?? null,
//     minRequiredScore: MIN_TOP_SCORE,
//   });
// }

    // ---------------- Special-case retrieval + robust checks ----------------

    // small helper to normalize text for simple substring/search work
    function normalizeText(s) {
      return (s || "").replace(/\s+/g, " ").replace(/['“”‘’"]/g, "").trim().toLowerCase();
    }







    




    // helper: scan chunks for a regex and return first match info
    function findRegexInChunks(items, regex, topN = null) {
      const pool = topN ? items.slice(0, topN) : items;
      for (let i = 0; i < pool.length; i++) {
        const it = pool[i];
        const m = (it.text || "").match(regex);
        if (m) {
          return { chunkIndex: it.chunkIndex, match: m[0], text: it.text };
        }
      }
      return null;
    }

    // normalize the question
    const qNorm = (question || "").toLowerCase();

    // 1) Special case: "opening scene summary" (prefer first K chunks)
    // e.g., "Give me a one-sentence summary of the opening scene."
    const isOpeningSummary = /\b(opening scene|one-sentence summary of the opening|summary of the opening)\b/i.test(question);
    // 2) Special case: "end of document" queries - use last K chunks
    const endTriggers = ["end of document","what happens at the end","what is at the end","at the end","end of the book","ending of the book","ending","what happens in the end"];
    const isEndQuery = endTriggers.some(t => qNorm.includes(t));
    // 3) Special case: date/term beginning queries
    const isTermDateQuery = /\b(term begins|term beginning|term start|beginning date|term begins on|term start date|term beginning date)\b/i.test(question) || /\bwhen.*term\b/i.test(question);

    // prepare results variable
    let results = null;

    // If opening summary -> use first K chunks to build context for summary
    if (isOpeningSummary) {
      const items = store.items || [];
      const firstK = 6;
      results = items.slice(0, Math.min(firstK, items.length)).map(it => ({
        chunkIndex: it.chunkIndex,
        score: 0.6,
        text: it.text,
        embedding: it.embedding
      }));
    }

    // If end-of-document query -> use last K chunks
    if (!results && isEndQuery) {
      const items = store.items || [];
      const lastK = 6;
      results = items.slice(Math.max(0, items.length - lastK)).map(it => ({
        chunkIndex: it.chunkIndex,
        score: 0.6,
        text: it.text,
        embedding: it.embedding
      }));
    }

    // If term/date query -> try to find an explicit date (e.g., "1 September") anywhere
    if (!results && isTermDateQuery) {
      // search whole doc for common date patterns like "1 September", "September 1", "1st September", "September 1st"
      const items = store.items || [];
      const dateRegex = /\b\d{1,2}(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/i;
      const dateAltRegex = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?\b/i;

      // search top-K then full if not found
      const topSearch = findRegexInChunks(items, dateRegex, 10) || findRegexInChunks(items, dateAltRegex, 10);
      const anySearch = topSearch || findRegexInChunks(items, dateRegex) || findRegexInChunks(items, dateAltRegex);

      if (anySearch) {
        // If we found a date, return immediately a grounded short answer (no LLM)
        return res.json({
          docId,
          question,
          topK: 1,
          answer: `${anySearch.match || anySearch.match?.[0] || anySearch.match} [chunk ${anySearch.chunkIndex}]`,
          sources: [{
            chunkIndex: anySearch.chunkIndex,
            score: 0.9,
            preview: (anySearch.text || "").slice(0, 220) + ((anySearch.text||"").length>220? "..." : "")
          }],
        });
      }
      // if not found, continue to normal retrieval below (we may still refuse)
    }

    // 2) Normal retrieval (if no earlier special-case populated results)
    if (!results) {
      const qVec = await embedText(question);
      results = topKChunks(store.items, qVec, topK);
    }

    // dynamic threshold
    const MIN_TOP_SCORE = minScoreForQuestion(question);

    // If low confidence -> refuse and return no sources
    if (!results.length || results[0].score < MIN_TOP_SCORE) {
      return res.json({
        docId,
        question,
        topK: 0,
        answer: "I don't know based on the provided document.",
        sources: [],
        lowConfidence: true,
        topScore: results[0]?.score ?? null,
        minRequiredScore: MIN_TOP_SCORE,
      });
    }

    // 3) Build context and proceed to LLM path (context is the retrieved results)
    const context = buildContext(results);




    const system = `
You are a helpful strict assistant for a RAG system.
Rules:
- YOU MUST ANSWER BASED SOLELY ON THE PROVIDED SOURCES.
- Use ONLY the provided SOURCES. STRICTLY Do NOT use outside knowledge.
- You must include at least ONE short direct quote from the SOURCES that supports your answer.
- If the SOURCES do not contain enough info, say: "I don't know based on the provided document."
- The sources might have matching keywords but would be out of context; understand the whole query and ignore those.
- Cite sources by chunk number like: [chunk 29]
- Keep the answer clear and concise.
- Answer in 1–2 sentences unless the user asks for more.
`.trim();

    const user = `
QUESTION:
${question}

SOURCES:
${context}
`.trim();

    const completion = await openai.chat.completions.create({
      model: CHAT_MODEL,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      temperature: 0.0,
    });

    // helper (add near top): normalize for matching
function normalizeForMatch(s) {
  return (s || "").replace(/\s+/g, " ").replace(/["'“”‘’]/g, "").trim().toLowerCase();
}

// call this after you get `answer` and you have `results` (retrieved chunks)
function answerIsGrounded(answer, results, minMatchLength = 18) {
  if (!answer || !results || results.length === 0) return false;
  const a = normalizeForMatch(answer);
  for (const it of results) {
    const chunk = normalizeForMatch(it.text);
    for (let start = 0; start + minMatchLength <= chunk.length; start += 6) {
      const sub = chunk.slice(start, start + minMatchLength);
      if (a.includes(sub)) return true;
    }
  }
  return false;
}

// usage after the completion:
const answer = completion.choices?.[0]?.message?.content ?? "";
if (!answerIsGrounded(answer, results, 18)) {
  // reject and respond safely
  return res.json({
    docId,
    question,
    topK: 0,
    answer: "I don't know based on the provided document.",
    sources: [],
    lowConfidence: true,
    reason: "ungrounded_answer_rejected"
  });
}






    

    

    return res.json({
      docId,
      question,
      topK: results.length,
      answer,
      sources: results.map((r) => ({
        chunkIndex: r.chunkIndex,
        score: r.score,
        preview: smartPreview(r.text, extractKeywords(question).join(" "), 260)


      })),
    });
  } catch (err) {
    console.error("Chat error:", err);
    return res.status(500).json({ error: "Chat failed", details: String(err) });
  }
});

export default router;
