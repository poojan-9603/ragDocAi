import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import uploadRoutes from "./routes/upload.js";
import embedRoutes from "./routes/embed.js";
import queryRoutes from "./routes/query.js";
import chatRoutes from "./routes/chat.js";
import statusRoutes from "./routes/status.js";

import fs from "fs";
import path from "path";

const ensureDir = (p) => {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
};

ensureDir(path.join(process.cwd(), "data"));
ensureDir(path.join(process.cwd(), "uploads"));







dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "rag-doc-ai" });
});

app.use("/", uploadRoutes);
app.use("/", embedRoutes);
app.use("/", queryRoutes);
app.use("/", chatRoutes);
app.use("/", statusRoutes);




const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));
