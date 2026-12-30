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
import { requireAuth, type AuthRequest } from "./src/middleware/auth.ts";
import {
  clearUserGameRecords,
  getAllNameStrings,
  getOrCreateUser,
  insertNamesBulk,
  listAllNames,
  listUserGameRecords,
  saveUserGameRecord,
  updateCustomNamesMeta,
  updateUserGameRecordName,
} from "./src/db/queries.ts";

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

  // Public: Load global shared name database for any player worldwide
  app.get("/api/names", async (_req, res) => {
    try {
      const rows = await listAllNames();
      res.json({ names: rows });
    } catch (error: unknown) {
      console.error("Failed to fetch global names:", error);
      const message =
        error instanceof Error ? error.message : "Could not load names.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Sync authenticated Google user profile into Cloud SQL
  app.post("/api/users/sync", requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? "";
      const name =
        typeof req.user!.name === "string" ? req.user!.name : null;
      const picture =
        typeof req.user!.picture === "string" ? req.user!.picture : null;

      const user = await getOrCreateUser(uid, email, name, picture);
      res.json({
        user: {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          photoUrl: user.photoUrl,
        },
      });
    } catch (error: unknown) {
      console.error("Failed to sync user:", error);
      const message =
        error instanceof Error ? error.message : "Could not sync account.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Add a single custom name globally to Cloud SQL
  app.post("/api/names", requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      const result = await insertNamesBulk([req.body ?? {}], dbUser.id, true);
      res.status(result.inserted > 0 ? 201 : 200).json({
        inserted: result.inserted,
        items: result.sanitized,
      });
    } catch (error: unknown) {
      console.error("Failed to add name:", error);
      const message =
        error instanceof Error ? error.message : "Could not save name.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Bulk import names globally into Cloud SQL
  app.post("/api/names/bulk", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawEntries = Array.isArray(req.body?.entries)
        ? req.body.entries
        : [];
      if (rawEntries.length === 0) {
        res.status(400).json({ error: "No valid names provided." });
        return;
      }
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      const result = await insertNamesBulk(rawEntries, dbUser.id, true);
      res.status(201).json({
        inserted: result.inserted,
        items: result.sanitized,
      });
    } catch (error: unknown) {
      console.error("Failed to bulk import names:", error);
      const message =
        error instanceof Error ? error.message : "Could not import names.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Update auto-detected gender/origin on custom names globally
  app.patch("/api/names/bulk", requireAuth, async (req: AuthRequest, res) => {
    try {
      const rawUpdates = Array.isArray(req.body?.entries)
        ? req.body.entries
        : [];
      if (rawUpdates.length === 0) {
        res.status(400).json({ error: "No valid name updates provided." });
        return;
      }
      await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      const updated = await updateCustomNamesMeta(rawUpdates);
      res.json({ updated });
    } catch (error: unknown) {
      console.error("Failed to update names:", error);
      const message =
        error instanceof Error ? error.message : "Could not update names.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Fetch authenticated user's global game history
  app.get("/api/history", requireAuth, async (req: AuthRequest, res) => {
    try {
      await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      const records = await listUserGameRecords(req.user!.uid);
      res.json({ records });
    } catch (error: unknown) {
      console.error("Failed to fetch game history:", error);
      const message =
        error instanceof Error ? error.message : "Could not load history.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Save a completed round to the user's global game history
  app.post("/api/history", requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      const record = await saveUserGameRecord(dbUser.id, req.body ?? {});
      res.status(201).json({ record });
    } catch (error: unknown) {
      console.error("Failed to save game history:", error);
      const message =
        error instanceof Error ? error.message : "Could not save history.";
      res.status(500).json({ error: message });
    }
  });

  // Protected: Update revealed name on a game record
  app.patch(
    "/api/history/:clientId",
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const clientId = String(req.params.clientId || "");
        const actualName =
          typeof req.body?.actualName === "string" ? req.body.actualName : "";
        if (!clientId || !actualName.trim()) {
          res.status(400).json({ error: "Missing record ID or name." });
          return;
        }
        const dbUser = await getOrCreateUser(
          req.user!.uid,
          req.user!.email ?? "",
          typeof req.user!.name === "string" ? req.user!.name : null,
          typeof req.user!.picture === "string" ? req.user!.picture : null
        );
        const updated = await updateUserGameRecordName(
          dbUser.id,
          clientId,
          actualName
        );
        res.json({ updated });
      } catch (error: unknown) {
        console.error("Failed to update game record:", error);
        const message =
          error instanceof Error ? error.message : "Could not update history.";
        res.status(500).json({ error: message });
      }
    }
  );

  // Protected: Clear authenticated user's game history
  app.delete("/api/history", requireAuth, async (req: AuthRequest, res) => {
    try {
      const dbUser = await getOrCreateUser(
        req.user!.uid,
        req.user!.email ?? "",
        typeof req.user!.name === "string" ? req.user!.name : null,
        typeof req.user!.picture === "string" ? req.user!.picture : null
      );
      await clearUserGameRecords(dbUser.id);
      res.json({ ok: true });
    } catch (error: unknown) {
      console.error("Failed to clear game history:", error);
      const message =
        error instanceof Error ? error.message : "Could not clear history.";
      res.status(500).json({ error: message });
    }
  });

  // Final-step FULL GLOBAL DATABASE AI guesser
  app.post("/api/nexora/final-guess", async (req, res) => {
    const body =
      req.body && typeof req.body === "object"
        ? { ...(req.body as Record<string, unknown>) }
        : {};
    try {
      const dbNames = await getAllNameStrings();
      const clientNames = Array.isArray(body.fullDatabase)
        ? body.fullDatabase.filter(
            (n: unknown): n is string => typeof n === "string"
          )
        : [];
      body.fullDatabase = Array.from(new Set([...dbNames, ...clientNames]));
    } catch (err) {
      console.error("Global DB read skipped during final-guess:", err);
    }
    const { status, payload } = await handleFinalGuessRequest(body);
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
