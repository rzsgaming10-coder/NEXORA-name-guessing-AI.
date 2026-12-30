import { and, desc, eq } from "drizzle-orm";
import { db } from "./index.ts";
import { gameRecords, names, users } from "./schema.ts";

export interface GlobalNameRecord {
  name: string;
  bangla: string;
  gender: "m" | "f" | "u";
  origin: "muslim" | "hindu" | "bangla" | "modern" | "indigenous";
  pop: 1 | 2 | 3;
  era: "c" | "m" | "b";
  themes: string;
  nick: boolean;
  formal: boolean;
  custom?: boolean;
}

export interface GlobalGameRecord {
  id: string;
  date: string;
  language: "bangla" | "banglish" | "english";
  outcome: "nexora_won" | "user_won" | "time_up";
  actualName?: string;
  questionsAsked: number;
  elapsedSeconds: number;
}

const VALID_GENDERS = new Set(["m", "f", "u"]);
const VALID_ORIGINS = new Set([
  "muslim",
  "hindu",
  "bangla",
  "modern",
  "indigenous",
]);
const VALID_ERAS = new Set(["c", "m", "b"]);
const VALID_LANGUAGES = new Set(["bangla", "banglish", "english"]);
const VALID_OUTCOMES = new Set(["nexora_won", "user_won", "time_up"]);

export function normalizeNameKey(rawName: string): string {
  return rawName.trim().toLowerCase().replace(/[^a-z]/g, "");
}

function sanitizeNameInput(raw: Partial<GlobalNameRecord>): {
  nameKey: string;
  name: string;
  bangla: string;
  gender: "m" | "f" | "u";
  origin: "muslim" | "hindu" | "bangla" | "modern" | "indigenous";
  pop: 1 | 2 | 3;
  era: "c" | "m" | "b";
  themes: string;
  nick: boolean;
  formal: boolean;
} | null {
  if (typeof raw.name !== "string") return null;
  const trimmed = raw.name.trim().slice(0, 50);
  if (trimmed.length < 2) return null;

  const isBangla = /[\u0980-\u09FF]/.test(trimmed);
  const eng = normalizeNameKey(trimmed);
  const baseKey = isBangla ? trimmed.toLowerCase().replace(/\s+/g, "") : eng;
  if (!baseKey || (!isBangla && (eng.length < 2 || eng.length > 24))) {
    return null;
  }

  const gender =
    raw.gender && VALID_GENDERS.has(raw.gender) ? raw.gender : "u";
  const origin =
    raw.origin && VALID_ORIGINS.has(raw.origin) ? raw.origin : "bangla";
  const pop = raw.pop === 1 || raw.pop === 2 || raw.pop === 3 ? raw.pop : 2;
  const era = raw.era && VALID_ERAS.has(raw.era) ? raw.era : "b";
  const formatted = isBangla
    ? trimmed
    : trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const bangla =
    typeof raw.bangla === "string" && raw.bangla.trim().length > 0
      ? raw.bangla.trim().slice(0, 60)
      : formatted;
  const themes =
    typeof raw.themes === "string" && raw.themes.trim().length > 0
      ? raw.themes.trim().slice(0, 12)
      : "P";

  return {
    nameKey: `${baseKey}|${gender}`,
    name: formatted,
    bangla,
    gender,
    origin,
    pop,
    era,
    themes,
    nick: typeof raw.nick === "boolean" ? raw.nick : formatted.length <= 4,
    formal: typeof raw.formal === "boolean" ? raw.formal : false,
  };
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
        photoUrl: photoUrl ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName ?? null,
          photoUrl: photoUrl ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error("Database user upsert failed:", error);
    throw new Error("Could not sync account right now. Please try again.", {
      cause: error,
    });
  }
}

export async function listAllNames(): Promise<GlobalNameRecord[]> {
  try {
    const rows = await db
      .select({
        name: names.name,
        bangla: names.bangla,
        gender: names.gender,
        origin: names.origin,
        pop: names.pop,
        era: names.era,
        themes: names.themes,
        nick: names.nick,
        formal: names.formal,
        isCustom: names.isCustom,
      })
      .from(names)
      .orderBy(desc(names.isCustom), desc(names.pop), names.name);

    return rows.map((row) => ({
      name: row.name,
      bangla: row.bangla,
      gender: VALID_GENDERS.has(row.gender)
        ? (row.gender as GlobalNameRecord["gender"])
        : "u",
      origin: VALID_ORIGINS.has(row.origin)
        ? (row.origin as GlobalNameRecord["origin"])
        : "bangla",
      pop: row.pop === 1 || row.pop === 2 || row.pop === 3 ? row.pop : 2,
      era: VALID_ERAS.has(row.era)
        ? (row.era as GlobalNameRecord["era"])
        : "b",
      themes: row.themes,
      nick: row.nick,
      formal: row.formal,
      ...(row.isCustom ? { custom: true } : {}),
    }));
  } catch (error) {
    console.error("Database list names failed:", error);
    throw new Error("Could not load names right now. Please try again.", {
      cause: error,
    });
  }
}

export async function getAllNameStrings(): Promise<string[]> {
  try {
    const rows = await db.select({ name: names.name }).from(names);
    return rows.map((r) => r.name);
  } catch (error) {
    console.error("Database fetch name strings failed:", error);
    throw new Error("Could not load name catalog right now.", { cause: error });
  }
}

export async function insertNamesBulk(
  rawEntries: Array<Partial<GlobalNameRecord>>,
  createdByUserId: number | null,
  isCustom = true
): Promise<{ inserted: number; sanitized: GlobalNameRecord[] }> {
  try {
    const deduped = new Map<string, ReturnType<typeof sanitizeNameInput>>();
    for (const raw of rawEntries) {
      const clean = sanitizeNameInput(raw);
      if (!clean) continue;
      if (!deduped.has(clean.nameKey)) {
        deduped.set(clean.nameKey, clean);
      }
    }

    const values = Array.from(deduped.values())
      .filter((v): v is NonNullable<typeof v> => v !== null)
      .slice(0, 1000);

    if (values.length === 0) {
      return { inserted: 0, sanitized: [] };
    }

    let insertedCount = 0;
    const insertedEntries: GlobalNameRecord[] = [];
    const CHUNK = 200;

    for (let i = 0; i < values.length; i += CHUNK) {
      const slice = values.slice(i, i + CHUNK).map((v) => ({
        nameKey: v.nameKey,
        name: v.name,
        bangla: v.bangla,
        gender: v.gender,
        origin: v.origin,
        pop: v.pop,
        era: v.era,
        themes: v.themes,
        nick: v.nick,
        formal: v.formal,
        isCustom,
        createdByUserId,
      }));

      const returning = await db
        .insert(names)
        .values(slice)
        .onConflictDoNothing({ target: names.nameKey })
        .returning({
          name: names.name,
          bangla: names.bangla,
          gender: names.gender,
          origin: names.origin,
          pop: names.pop,
          era: names.era,
          themes: names.themes,
          nick: names.nick,
          formal: names.formal,
          isCustom: names.isCustom,
        });

      insertedCount += returning.length;
      for (const row of returning) {
        insertedEntries.push({
          name: row.name,
          bangla: row.bangla,
          gender: row.gender as GlobalNameRecord["gender"],
          origin: row.origin as GlobalNameRecord["origin"],
          pop: row.pop as 1 | 2 | 3,
          era: row.era as "c" | "m" | "b",
          themes: row.themes,
          nick: row.nick,
          formal: row.formal,
          ...(row.isCustom ? { custom: true } : {}),
        });
      }
    }

    return { inserted: insertedCount, sanitized: insertedEntries };
  } catch (error) {
    console.error("Database bulk insert names failed:", error);
    throw new Error("Could not save names right now. Please try again.", {
      cause: error,
    });
  }
}

export async function updateCustomNamesMeta(
  rawUpdates: Array<Partial<GlobalNameRecord>>
): Promise<number> {
  try {
    const updateMap = new Map<
      string,
      { gender: "m" | "f" | "u"; origin: GlobalNameRecord["origin"] }
    >();
    for (const raw of rawUpdates) {
      const clean = sanitizeNameInput(raw);
      if (!clean) continue;
      updateMap.set(normalizeNameKey(clean.name), {
        gender: clean.gender,
        origin: clean.origin,
      });
    }
    if (updateMap.size === 0) return 0;

    const existingCustom = await db
      .select({
        id: names.id,
        name: names.name,
        gender: names.gender,
        origin: names.origin,
      })
      .from(names)
      .where(eq(names.isCustom, true));

    let changed = 0;
    for (const row of existingCustom) {
      const eng = normalizeNameKey(row.name);
      const upd = updateMap.get(eng);
      if (!upd) continue;
      if (row.gender === upd.gender && row.origin === upd.origin) continue;

      const newKey = `${eng}|${upd.gender}`;
      await db
        .update(names)
        .set({
          gender: upd.gender,
          origin: upd.origin,
          nameKey: newKey,
        })
        .where(eq(names.id, row.id));
      changed++;
    }

    return changed;
  } catch (error) {
    console.error("Database update custom names failed:", error);
    throw new Error("Could not update names right now. Please try again.", {
      cause: error,
    });
  }
}

export async function listUserGameRecords(
  uid: string
): Promise<GlobalGameRecord[]> {
  try {
    const rows = await db
      .select({
        clientId: gameRecords.clientId,
        playedAt: gameRecords.playedAt,
        language: gameRecords.language,
        outcome: gameRecords.outcome,
        actualName: gameRecords.actualName,
        questionsAsked: gameRecords.questionsAsked,
        elapsedSeconds: gameRecords.elapsedSeconds,
      })
      .from(gameRecords)
      .innerJoin(users, eq(gameRecords.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(gameRecords.playedAt))
      .limit(100);

    return rows.map((row) => ({
      id: row.clientId,
      date: row.playedAt.toISOString(),
      language: VALID_LANGUAGES.has(row.language)
        ? (row.language as GlobalGameRecord["language"])
        : "bangla",
      outcome: VALID_OUTCOMES.has(row.outcome)
        ? (row.outcome as GlobalGameRecord["outcome"])
        : "user_won",
      ...(row.actualName ? { actualName: row.actualName } : {}),
      questionsAsked: row.questionsAsked,
      elapsedSeconds: row.elapsedSeconds,
    }));
  } catch (error) {
    console.error("Database list game records failed:", error);
    throw new Error("Could not load game history right now.", { cause: error });
  }
}

export async function saveUserGameRecord(
  userId: number,
  raw: Partial<GlobalGameRecord>
): Promise<GlobalGameRecord | null> {
  try {
    if (typeof raw.id !== "string" || raw.id.trim().length === 0) return null;
    const language =
      raw.language && VALID_LANGUAGES.has(raw.language)
        ? raw.language
        : "bangla";
    const outcome =
      raw.outcome && VALID_OUTCOMES.has(raw.outcome) ? raw.outcome : "user_won";
    const questionsAsked = Math.max(
      0,
      Math.min(200, Math.floor(Number(raw.questionsAsked) || 0))
    );
    const elapsedSeconds = Math.max(
      0,
      Math.min(3600, Math.floor(Number(raw.elapsedSeconds) || 0))
    );
    const actualName =
      typeof raw.actualName === "string" && raw.actualName.trim().length > 0
        ? raw.actualName.trim().slice(0, 60)
        : null;

    const inserted = await db
      .insert(gameRecords)
      .values({
        clientId: raw.id.trim().slice(0, 80),
        userId,
        language,
        outcome,
        actualName,
        questionsAsked,
        elapsedSeconds,
      })
      .onConflictDoNothing({ target: gameRecords.clientId })
      .returning();

    const row = inserted[0];
    if (!row) return null;

    return {
      id: row.clientId,
      date: row.playedAt.toISOString(),
      language: row.language as GlobalGameRecord["language"],
      outcome: row.outcome as GlobalGameRecord["outcome"],
      ...(row.actualName ? { actualName: row.actualName } : {}),
      questionsAsked: row.questionsAsked,
      elapsedSeconds: row.elapsedSeconds,
    };
  } catch (error) {
    console.error("Database save game record failed:", error);
    throw new Error("Could not save game record right now.", { cause: error });
  }
}

export async function updateUserGameRecordName(
  userId: number,
  clientId: string,
  actualName: string
): Promise<boolean> {
  try {
    const cleanName = actualName.trim().slice(0, 60);
    if (!cleanName || !clientId.trim()) return false;
    const updated = await db
      .update(gameRecords)
      .set({ actualName: cleanName })
      .where(
        and(
          eq(gameRecords.userId, userId),
          eq(gameRecords.clientId, clientId.trim())
        )
      )
      .returning({ id: gameRecords.id });
    return updated.length > 0;
  } catch (error) {
    console.error("Database update game record failed:", error);
    throw new Error("Could not update game record right now.", {
      cause: error,
    });
  }
}

export async function clearUserGameRecords(userId: number): Promise<void> {
  try {
    await db.delete(gameRecords).where(eq(gameRecords.userId, userId));
  } catch (error) {
    console.error("Database clear game records failed:", error);
    throw new Error("Could not clear game history right now.", {
      cause: error,
    });
  }
}
