import express from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { hasAnyGeminiKey } from "./server/gemini.ts";
import {
  handleClassifyRequest,
  handleFinalGuessRequest,
} from "./server/nexoraHandlers.ts";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "6mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, geminiConfigured: hasAnyGeminiKey() });
  });

  // Final-step FULL DATABASE AI guesser (shared with Vercel /api/nexora/final-guess.ts)
  app.post("/api/nexora/final-guess", async (req, res) => {
    const { status, payload } = await handleFinalGuessRequest(req.body);
    res.status(status).json(payload);
  });

  // Auto-detect gender & origin for bulk-imported names (shared with Vercel /api/nexora/classify.ts)
  app.post("/api/nexora/classify", async (req, res) => {
    const { status, payload } = await handleClassifyRequest(req.body);
    res.status(status).json(payload);
  });

  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NEXORA server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
