import type { User } from "firebase/auth";
import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  type Timestamp,
} from "firebase/firestore";
import type { NameEntry } from "../data/bdNamesIndex";
import type { GameRecord, Language } from "../types/game";
import { db, handleFirestoreError, OperationType } from "./firebase";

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

function isBanglaText(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function toAsciiHex(text: string): string {
  const bytes = new TextEncoder().encode(text.toLowerCase().replace(/\s+/g, ""));
  let hex = "";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex.slice(0, 60);
}

export function makeNameKey(
  rawName: string,
  gender: "m" | "f" | "u"
): string | null {
  const trimmed = rawName.trim();
  if (trimmed.length < 2) return null;
  if (isBanglaText(trimmed)) {
    const hex = toAsciiHex(trimmed);
    if (!hex) return null;
    return `bn_${hex}_${gender}`.slice(0, 80);
  }
  const clean = trimmed.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length < 2 || clean.length > 24) return null;
  return `${clean}_${gender}`;
}

export function makeSafeRecordId(rawId: string): string {
  const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
  return clean || `rec_${Date.now()}`;
}

function sanitizeNamePayload(
  entry: NameEntry,
  uid: string
): {
  nameKey: string;
  name: string;
  bangla: string;
  gender: "m" | "f" | "u";
  origin: NameEntry["origin"];
  pop: 1 | 2 | 3;
  era: "c" | "m" | "b";
  themes: string;
  nick: boolean;
  formal: boolean;
  visibility: "global";
  createdByUid: string;
} | null {
  const trimmed = entry.name.trim().slice(0, 50);
  if (trimmed.length < 2) return null;
  const gender: "m" | "f" | "u" = VALID_GENDERS.has(entry.gender)
    ? entry.gender
    : "u";
  const nameKey = makeNameKey(trimmed, gender);
  if (!nameKey) return null;

  const formatted = isBanglaText(trimmed)
    ? trimmed
    : trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const origin: NameEntry["origin"] = VALID_ORIGINS.has(entry.origin)
    ? entry.origin
    : "bangla";
  const bangla =
    typeof entry.bangla === "string" && entry.bangla.trim().length > 0
      ? entry.bangla.trim().slice(0, 60)
      : formatted;
  const pop: 1 | 2 | 3 =
    entry.pop === 1 || entry.pop === 2 || entry.pop === 3 ? entry.pop : 2;
  const era: "c" | "m" | "b" = VALID_ERAS.has(entry.era) ? entry.era : "b";
  const themes =
    typeof entry.themes === "string" && entry.themes.trim().length > 0
      ? entry.themes.trim().slice(0, 12)
      : "P";

  return {
    nameKey,
    name: formatted,
    bangla,
    gender,
    origin,
    pop,
    era,
    themes,
    nick: Boolean(entry.nick),
    formal: Boolean(entry.formal),
    visibility: "global",
    createdByUid: uid.slice(0, 128),
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  try {
    const snap = await getDoc(ref);
    const email = (user.email || "").trim().slice(0, 200);
    if (!email) return;

    const displayName = user.displayName?.trim().slice(0, 120);
    const photoUrl = user.photoURL?.trim().slice(0, 500);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (displayName) payload.displayName = displayName;
      if (photoUrl) payload.photoUrl = photoUrl;
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        email,
        updatedAt: serverTimestamp(),
      };
      if (displayName) updatePayload.displayName = displayName;
      if (photoUrl) updatePayload.photoUrl = photoUrl;
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const CACHE_DB_NAME = "nexora_names_cache_db";
const CACHE_STORE = "kv";
const CACHE_KEY = "global_custom_v2";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour (always re-fetches immediately if remote count changes)

type CompactCustomTuple = [
  string, // name
  string, // bangla ("" means same as name)
  "m" | "f" | "u",
  NameEntry["origin"],
  1 | 2 | 3,
  "c" | "m" | "b",
  string, // themes
  0 | 1, // nick
  0 | 1, // formal
];

interface CachedCustomNames {
  count: number;
  fetchedAt: number;
  tuples: CompactCustomTuple[];
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CACHE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(CACHE_STORE)) {
          database.createObjectStore(CACHE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readCustomNamesCache(): Promise<CachedCustomNames | null> {
  const database = await openCacheDb();
  if (!database) return null;
  return new Promise((resolve) => {
    try {
      const tx = database.transaction(CACHE_STORE, "readonly");
      const req = tx.objectStore(CACHE_STORE).get(CACHE_KEY);
      req.onsuccess = () => {
        const parsed = req.result as CachedCustomNames | undefined;
        if (
          parsed &&
          typeof parsed.count === "number" &&
          typeof parsed.fetchedAt === "number" &&
          Array.isArray(parsed.tuples)
        ) {
          resolve(parsed);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeCustomNamesCache(
  count: number,
  items: NameEntry[]
): Promise<void> {
  const database = await openCacheDb();
  if (!database) return;
  const tuples: CompactCustomTuple[] = items.map((item) => [
    item.name,
    item.bangla === item.name ? "" : item.bangla,
    item.gender,
    item.origin,
    item.pop,
    item.era,
    item.themes,
    item.nick ? 1 : 0,
    item.formal ? 1 : 0,
  ]);
  const payload: CachedCustomNames = {
    count,
    fetchedAt: Date.now(),
    tuples,
  };
  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(CACHE_STORE, "readwrite");
      tx.objectStore(CACHE_STORE).put(payload, CACHE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function expandCachedTuples(tuples: CompactCustomTuple[]): NameEntry[] {
  return tuples.map((t) => ({
    name: t[0],
    bangla: t[1] || t[0],
    gender: VALID_GENDERS.has(t[2]) ? t[2] : "u",
    origin: VALID_ORIGINS.has(t[3]) ? t[3] : "bangla",
    pop: t[4] === 1 || t[4] === 2 || t[4] === 3 ? t[4] : 2,
    era: VALID_ERAS.has(t[5]) ? t[5] : "b",
    themes: typeof t[6] === "string" ? t[6] : "P",
    nick: t[7] === 1,
    formal: t[8] === 1,
    custom: true,
  }));
}

export function invalidateCustomNamesCache(): void {
  void openCacheDb().then((database) => {
    if (!database) return;
    try {
      const tx = database.transaction(CACHE_STORE, "readwrite");
      tx.objectStore(CACHE_STORE).delete(CACHE_KEY);
    } catch {
      // ignore
    }
  });
}

export async function fetchGlobalCustomNames(): Promise<NameEntry[]> {
  const path = "customNames";
  try {
    const baseQuery = query(
      collection(db, path),
      where("visibility", "==", "global")
    );
    const cached = await readCustomNamesCache();

    // Cheap aggregation count check (1 read): reuse full IndexedDB cache when remote count is unchanged
    const countSnap = await getCountFromServer(baseQuery);
    const remoteCount = countSnap.data().count;
    if (
      cached &&
      cached.count === remoteCount &&
      (cached.tuples.length > 0 || remoteCount === 0) &&
      Date.now() - cached.fetchedAt < CACHE_TTL_MS
    ) {
      return expandCachedTuples(cached.tuples);
    }

    // Paginate through EVERY document in customNames (no 5,000 cap!)
    const PAGE_SIZE = 2500;
    const MAX_TOTAL = 50000;
    const items: NameEntry[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;

    while (items.length < MAX_TOTAL) {
      const pageQuery: Query<DocumentData> = lastDoc
        ? query(
            baseQuery,
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(PAGE_SIZE)
          )
        : query(baseQuery, orderBy(documentId()), limit(PAGE_SIZE));

      const snap: QuerySnapshot<DocumentData> = await getDocs(pageQuery);
      if (snap.empty) break;

      for (const d of snap.docs) {
        const data = d.data();
        if (typeof data.name !== "string" || data.name.trim().length < 2) {
          continue;
        }
        items.push({
          name: data.name,
          bangla: typeof data.bangla === "string" ? data.bangla : data.name,
          gender: VALID_GENDERS.has(data.gender) ? data.gender : "u",
          origin: VALID_ORIGINS.has(data.origin) ? data.origin : "bangla",
          pop: data.pop === 1 || data.pop === 2 || data.pop === 3 ? data.pop : 2,
          era: VALID_ERAS.has(data.era) ? data.era : "b",
          themes: typeof data.themes === "string" ? data.themes : "P",
          nick: Boolean(data.nick),
          formal: Boolean(data.formal),
          custom: true,
        });
      }

      lastDoc = snap.docs[snap.docs.length - 1];
      if (snap.docs.length < PAGE_SIZE) break;
    }

    await writeCustomNamesCache(remoteCount, items);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveGlobalCustomName(
  entry: NameEntry,
  uid: string
): Promise<boolean> {
  const clean = sanitizeNamePayload(entry, uid);
  if (!clean) {
    throw new Error("Please enter a valid name.");
  }
  const path = `customNames/${clean.nameKey}`;
  const ref = doc(db, "customNames", clean.nameKey);
  try {
    const existingSnap = await getDocFromServer(ref);
    if (existingSnap.exists()) {
      return false;
    }
    await setDoc(ref, {
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    invalidateCustomNamesCache();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveGlobalCustomNamesBulk(
  entries: NameEntry[],
  uid: string,
  knownKeys: Set<string>
): Promise<number> {
  const seen = new Set<string>(knownKeys);
  const candidates: Array<NonNullable<ReturnType<typeof sanitizeNamePayload>>> =
    [];

  for (const entry of entries) {
    const clean = sanitizeNamePayload(entry, uid);
    if (!clean) continue;
    if (seen.has(clean.nameKey)) continue;
    seen.add(clean.nameKey);
    candidates.push(clean);
  }

  if (candidates.length === 0) return 0;

  // Authoritatively check ONLY the candidate document IDs (works past 11,930+ docs with no full scan)
  const validFresh: typeof candidates = [];
  const CHECK_CONCURRENCY = 25;
  for (let i = 0; i < candidates.length; i += CHECK_CONCURRENCY) {
    const slice = candidates.slice(i, i + CHECK_CONCURRENCY);
    try {
      const snaps = await Promise.all(
        slice.map((item) => getDocFromServer(doc(db, "customNames", item.nameKey)))
      );
      for (let j = 0; j < slice.length; j++) {
        if (!snaps[j].exists()) {
          validFresh.push(slice[j]);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, "customNames");
    }
  }

  if (validFresh.length === 0) return 0;

  const CHUNK_SIZE = 100;
  let totalSaved = 0;

  for (let i = 0; i < validFresh.length; i += CHUNK_SIZE) {
    const chunk = validFresh.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      const ref = doc(db, "customNames", item.nameKey);
      batch.set(ref, {
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      totalSaved += chunk.length;
    } catch (error) {
      // If a concurrent write collided on one doc in the chunk, skip existing docs individually
      let recovered = 0;
      for (const item of chunk) {
        const ref = doc(db, "customNames", item.nameKey);
        try {
          const check = await getDocFromServer(ref);
          if (check.exists()) continue;
          await setDoc(ref, {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          recovered++;
        } catch (singleErr) {
          console.error("Failed saving custom name:", item.nameKey, singleErr);
          handleFirestoreError(
            singleErr,
            OperationType.CREATE,
            `customNames/${item.nameKey}`
          );
        }
      }
      if (recovered === 0 && error) {
        console.warn("Skipped already-existing batch items.");
      }
      totalSaved += recovered;
    }
  }

  if (totalSaved > 0) {
    invalidateCustomNamesCache();
  }
  return totalSaved;
}

export async function updateGlobalCustomNamesMeta(
  updates: NameEntry[]
): Promise<number> {
  const path = "customNames";
  try {
    const candidateKeys: Array<{
      key: string;
      gender: "m" | "f" | "u";
      origin: NameEntry["origin"];
    }> = [];
    const seenKeys = new Set<string>();

    for (const u of updates) {
      const gender: "m" | "f" | "u" = VALID_GENDERS.has(u.gender)
        ? u.gender
        : "u";
      const origin: NameEntry["origin"] = VALID_ORIGINS.has(u.origin)
        ? u.origin
        : "bangla";
      for (const g of ["u", "m", "f"] as const) {
        const key = makeNameKey(u.name, g);
        if (!key || seenKeys.has(key)) continue;
        seenKeys.add(key);
        candidateKeys.push({ key, gender, origin });
      }
    }

    const toUpdate: Array<{
      id: string;
      gender: "m" | "f" | "u";
      origin: NameEntry["origin"];
    }> = [];

    const CHECK_CONCURRENCY = 25;
    for (let i = 0; i < candidateKeys.length; i += CHECK_CONCURRENCY) {
      const slice = candidateKeys.slice(i, i + CHECK_CONCURRENCY);
      const snaps = await Promise.all(
        slice.map((item) => getDocFromServer(doc(db, path, item.key)))
      );
      for (let j = 0; j < slice.length; j++) {
        const snap = snaps[j];
        if (!snap.exists()) continue;
        const data = snap.data();
        if (
          data.gender === slice[j].gender &&
          data.origin === slice[j].origin
        ) {
          continue;
        }
        toUpdate.push({
          id: snap.id,
          gender: slice[j].gender,
          origin: slice[j].origin,
        });
      }
    }

    const CHUNK_SIZE = 100;
    for (let i = 0; i < toUpdate.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const item of toUpdate.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, path, item.id), {
          gender: item.gender,
          origin: item.origin,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    if (toUpdate.length > 0) {
      invalidateCustomNamesCache();
    }

    return toUpdate.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserGameHistory(uid: string): Promise<GameRecord[]> {
  const path = `users/${uid}/gameHistory`;
  try {
    const q = query(
      collection(db, "users", uid, "gameHistory"),
      where("userId", "==", uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const items: Array<GameRecord & { _ms: number }> = [];

    for (const d of snap.docs) {
      const data = d.data();
      const ts = data.playedAt as Timestamp | undefined;
      const dateMs =
        ts && typeof ts.toMillis === "function" ? ts.toMillis() : Date.now();
      items.push({
        id: typeof data.clientId === "string" ? data.clientId : d.id,
        date: new Date(dateMs).toISOString(),
        language: VALID_LANGUAGES.has(data.language)
          ? (data.language as Language)
          : "bangla",
        outcome: VALID_OUTCOMES.has(data.outcome)
          ? (data.outcome as GameRecord["outcome"])
          : "user_won",
        ...(typeof data.actualName === "string" && data.actualName
          ? { actualName: data.actualName }
          : {}),
        questionsAsked: Number(data.questionsAsked) || 0,
        elapsedSeconds: Number(data.elapsedSeconds) || 0,
        _ms: dateMs,
      });
    }

    items.sort((a, b) => b._ms - a._ms);
    return items.map(({ _ms: _ignored, ...rest }) => rest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserGameHistoryRecord(
  uid: string,
  record: GameRecord
): Promise<void> {
  const recordId = makeSafeRecordId(record.id);
  const path = `users/${uid}/gameHistory/${recordId}`;
  try {
    const payload: Record<string, unknown> = {
      clientId: recordId,
      userId: uid,
      language: VALID_LANGUAGES.has(record.language)
        ? record.language
        : "bangla",
      outcome: VALID_OUTCOMES.has(record.outcome) ? record.outcome : "user_won",
      questionsAsked: Math.max(
        0,
        Math.min(200, Math.floor(Number(record.questionsAsked) || 0))
      ),
      elapsedSeconds: Math.max(
        0,
        Math.min(3600, Math.floor(Number(record.elapsedSeconds) || 0))
      ),
      playedAt: serverTimestamp(),
    };
    if (record.actualName && record.actualName.trim()) {
      payload.actualName = record.actualName.trim().slice(0, 60);
    }
    await setDoc(doc(db, "users", uid, "gameHistory", recordId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserGameHistoryName(
  uid: string,
  rawId: string,
  actualName: string
): Promise<void> {
  const recordId = makeSafeRecordId(rawId);
  const cleanName = actualName.trim().slice(0, 60);
  if (!cleanName) return;
  const path = `users/${uid}/gameHistory/${recordId}`;
  try {
    await updateDoc(doc(db, "users", uid, "gameHistory", recordId), {
      actualName: cleanName,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearUserGameHistory(uid: string): Promise<void> {
  const path = `users/${uid}/gameHistory`;
  try {
    const snap = await getDocs(
      query(
        collection(db, "users", uid, "gameHistory"),
        where("userId", "==", uid),
        limit(100)
      )
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
