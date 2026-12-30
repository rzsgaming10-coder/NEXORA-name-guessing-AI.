import { BD_NAMES_MALE_MUSLIM, CompactNameEntry } from "./bdNamesMaleMuslim";
import { BD_NAMES_FEMALE_MUSLIM } from "./bdNamesFemaleMuslim";
import { BD_NAMES_HINDU_OTHER } from "./bdNamesHinduOther";
import { BD_NAMES_EXPANDED } from "./bdNamesExpanded";
import { BD_NAMES_FOREBEARS } from "./bdNamesForebears";
import { BD_NAMES_MIGRATED } from "./bdNamesMigrated";

export interface NameEntry {
  name: string;
  bangla: string;
  gender: "m" | "f" | "u";
  origin: "muslim" | "hindu" | "bangla" | "modern" | "indigenous";
  pop: 1 | 2 | 3; // 3 = very common, 1 = uncommon
  era: "c" | "m" | "b"; // classic, modern, both
  themes: string;
  nick: boolean;
  formal: boolean;
  custom?: boolean;
}

const CUSTOM_NAMES_KEY = "nexora_custom_bd_names_v2";

function normEng(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z]/g, "");
}

function expandEntry(raw: CompactNameEntry): NameEntry {
  return {
    name: raw[0].trim(),
    bangla: raw[1].trim(),
    gender: raw[2],
    origin: raw[3],
    pop: raw[4],
    era: raw[5],
    themes: raw[6],
    nick: raw[7] === 1,
    formal: raw[8] === 1,
  };
}

/**
 * Deduplicate by normalized English spelling + gender so alternate real
 * English spellings (e.g. Shakib & Sakib, Farjana & Farzana, Arnab & Arnob)
 * are ALL preserved for exact English-spelling matching without duplicates.
 */
function buildBuiltInDatabase(): NameEntry[] {
  const byKey = new Map<string, NameEntry>();
  const all = [
    ...BD_NAMES_MALE_MUSLIM,
    ...BD_NAMES_FEMALE_MUSLIM,
    ...BD_NAMES_HINDU_OTHER,
    ...BD_NAMES_EXPANDED,
    ...BD_NAMES_FOREBEARS,
    ...BD_NAMES_MIGRATED,
  ];
  for (const raw of all) {
    const entry = expandEntry(raw);
    const eng = normEng(entry.name);
    if (!eng) continue;
    const key = `${eng}|${entry.gender}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, entry);
    } else if (entry.pop > existing.pop) {
      byKey.set(key, entry);
    }
  }
  return Array.from(byKey.values());
}

export const BUILT_IN_BD_NAMES: NameEntry[] = buildBuiltInDatabase();

export function loadCustomNames(): NameEntry[] {
  try {
    const raw = localStorage.getItem(CUSTOM_NAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomName(entry: NameEntry): NameEntry[] {
  const current = loadCustomNames();
  const targetEng = normEng(entry.name);
  const exists = current.some(
    (c) => normEng(c.name) === targetEng && c.gender === entry.gender
  );
  if (exists) return current;
  const next = [{ ...entry, custom: true }, ...current].slice(0, 5000);
  try {
    localStorage.setItem(CUSTOM_NAMES_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function saveCustomNamesBulk(entries: NameEntry[]): number {
  const current = loadCustomNames();
  const seen = new Set<string>(
    [...current, ...BUILT_IN_BD_NAMES].map(
      (n) => `${normEng(n.name)}|${n.gender}`
    )
  );
  const fresh: NameEntry[] = [];
  for (const entry of entries) {
    const eng = normEng(entry.name);
    if (eng.length < 2 || eng.length > 24) continue;
    const key = `${eng}|${entry.gender}`;
    if (seen.has(key)) continue;
    seen.add(key);
    fresh.push({ ...entry, custom: true });
  }
  if (fresh.length === 0) return 0;
  const next = [...fresh, ...current].slice(0, 5000);
  try {
    localStorage.setItem(CUSTOM_NAMES_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return fresh.length;
}

export function updateCustomNames(updates: NameEntry[]): number {
  const current = loadCustomNames();
  const byKey = new Map<string, NameEntry>();
  for (const u of updates) {
    byKey.set(normEng(u.name), u);
  }
  let changed = 0;
  const next = current.map((item) => {
    const upd = byKey.get(normEng(item.name));
    if (!upd) return item;
    if (item.gender === upd.gender && item.origin === upd.origin) return item;
    changed++;
    return {
      ...item,
      gender: upd.gender,
      origin: upd.origin,
      custom: true,
    };
  });
  if (changed > 0) {
    try {
      localStorage.setItem(CUSTOM_NAMES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return changed;
}

export function getAllNames(): NameEntry[] {
  const custom = loadCustomNames();
  const seen = new Set<string>();
  const merged: NameEntry[] = [];
  for (const item of [...custom, ...BUILT_IN_BD_NAMES]) {
    const key = `${normEng(item.name)}|${item.gender}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

export function isBanglaText(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

export function inferNameTraits(
  rawName: string,
  gender: "m" | "f" | "u" = "u",
  origin: NameEntry["origin"] = "bangla"
): NameEntry {
  const clean = rawName.trim();
  const formatted = isBanglaText(clean)
    ? clean
    : clean.charAt(0).toUpperCase() + clean.slice(1);
  return {
    name: formatted,
    bangla: formatted,
    gender,
    origin,
    pop: 2,
    era: "b",
    themes: "P",
    nick: clean.length <= 4,
    formal: false,
    custom: true,
  };
}
