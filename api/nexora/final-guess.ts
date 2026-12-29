import {
  handleFinalGuessRequest,
  readJsonBody,
} from "../../server/nexoraHandlers.ts";

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const { status, payload } = await handleFinalGuessRequest(body);
    res.status(status).json(payload);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Could not read request payload.";
    res.status(400).json({ error: msg });
  }
}
