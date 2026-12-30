import "dotenv/config";
import { BUILT_IN_BD_NAMES } from "../data/bdNamesIndex.ts";
import { db } from "./index.ts";
import { names } from "./schema.ts";
import { normalizeNameKey } from "./queries.ts";

async function seed() {
  const deduped = new Map<
    string,
    {
      nameKey: string;
      name: string;
      bangla: string;
      gender: string;
      origin: string;
      pop: number;
      era: string;
      themes: string;
      nick: boolean;
      formal: boolean;
      isCustom: boolean;
    }
  >();

  for (const entry of BUILT_IN_BD_NAMES) {
    const clean = entry.name.trim();
    const eng = normalizeNameKey(clean);
    if (!eng) continue;
    const nameKey = `${eng}|${entry.gender}`;
    if (!deduped.has(nameKey)) {
      deduped.set(nameKey, {
        nameKey,
        name: clean,
        bangla: entry.bangla.trim() || clean,
        gender: entry.gender,
        origin: entry.origin,
        pop: entry.pop,
        era: entry.era,
        themes: entry.themes || "P",
        nick: Boolean(entry.nick),
        formal: Boolean(entry.formal),
        isCustom: false,
      });
    }
  }

  const rows = Array.from(deduped.values());
  const CHUNK_SIZE = 250;
  let inserted = 0;

  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const res = await db
      .insert(names)
      .values(chunk)
      .onConflictDoNothing({ target: names.nameKey })
      .returning({ id: names.id });
    inserted += res.length;
  }

  console.log(`Seed complete: ${inserted} new names inserted (${rows.length} total checked).`);
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
