import express from "express";
import fs from "fs";
import path from "path";

const router = express.Router();

router.get("/status/:docId", (req, res) => {
  const { docId } = req.params;

  const chunksPath = path.join(path.resolve(), "data", `${docId}.json`);
  const embPath = path.join(path.resolve(), "data", `${docId}.embeddings.json`);

  return res.json({
    docId,
    hasChunks: fs.existsSync(chunksPath),
    hasEmbeddings: fs.existsSync(embPath),
  });
});

export default router;
