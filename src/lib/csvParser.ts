import type { NameEntry } from "../data/bdNamesIndex";

export interface ParsedCsvName {
  name: string;
  bangla?: string;
  gender?: "m" | "f" | "u";
  origin?: NameEntry["origin"];
}

export interface ParsedCsvResult {
  items: ParsedCsvName[];
  hasHeader: boolean;
  detectedColumns: string[];
  totalRowsRead: number;
}

const NAME_HEADERS = new Set([
  "name",
  "names",
  "first name",
  "firstname",
  "first_name",
  "forename",
  "forenames",
  "english",
  "english name",
  "english_name",
  "full name",
  "given name",
  "নাম",
]);

const GENDER_HEADERS = new Set([
  "gender",
  "sex",
  "m/f",
  "boy/girl",
  "লিঙ্গ",
]);

const ORIGIN_HEADERS = new Set([
  "origin",
  "religion",
  "category",
  "culture",
  "tradition",
  "type",
]);

const BANGLA_HEADERS = new Set([
  "bangla",
  "bengali",
  "bangla name",
  "bangla_name",
  "bengali name",
  "বাংলা",
  "বাংলা নাম",
]);

function detectDelimiter(sampleLine: string): "," | ";" | "\t" {
  let commas = 0;
  let semis = 0;
  let tabs = 0;
  let inQuotes = false;

  for (let i = 0; i < sampleLine.length; i++) {
    const ch = sampleLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commas++;
      else if (ch === ";") semis++;
      else if (ch === "\t") tabs++;
    }
  }

  if (tabs >= commas && tabs >= semis && tabs > 0) return "\t";
  if (semis > commas && semis > 0) return ";";
  return ",";
}

export function parseCsvRows(rawText: string): string[][] {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const firstNonEmpty = cleaned.split("\n").find((line) => line.trim().length > 0) ?? "";
  const delimiter = detectDelimiter(firstNonEmpty);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function parseGenderValue(raw: string | undefined): "m" | "f" | "u" | undefined {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (!v) return undefined;
  if (v === "m" || v === "male" || v === "boy" || v === "chele" || v === "ছেলে" || v === "পুরুষ") {
    return "m";
  }
  if (v === "f" || v === "female" || v === "girl" || v === "meye" || v === "মেয়ে" || v === "মেয়ে" || v === "নারী") {
    return "f";
  }
  if (v === "u" || v === "unisex" || v === "both" || v === "mixed" || v === "উভয়" || v === "উভয়") {
    return "u";
  }
  return undefined;
}

function parseOriginValue(raw: string | undefined): NameEntry["origin"] | undefined {
  if (!raw) return undefined;
  const v = raw.trim().toLowerCase();
  if (!v) return undefined;
  if (v.includes("muslim") || v.includes("islamic") || v.includes("arab") || v.includes("মুসলিম")) {
    return "muslim";
  }
  if (v.includes("hindu") || v.includes("sanskrit") || v.includes("হিন্দু")) {
    return "hindu";
  }
  if (v.includes("indigenous") || v.includes("tribal") || v.includes("আদিবাসী")) {
    return "indigenous";
  }
  if (v.includes("modern") || v.includes("global") || v.includes("christian") || v.includes("আধুনিক")) {
    return "modern";
  }
  if (v.includes("bangla") || v.includes("bengali") || v.includes("বাংলা")) {
    return "bangla";
  }
  return undefined;
}

function cleanNameToken(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Preserve Bangla script names directly
  if (/[\u0980-\u09FF]/.test(trimmed)) {
    const cleanBn = trimmed.replace(/[0-9,.;:"'()[\]{}]/g, "").trim();
    return cleanBn.length >= 2 && cleanBn.length <= 50 ? cleanBn : null;
  }

  // English name: strip digits/punctuation, take first word token if full row snippet
  const letters = trimmed.replace(/[^a-zA-Z\s'-]/g, " ").trim();
  const firstWord = (letters.split(/\s+/)[0] || "").replace(/^['-]+|['-]+$/g, "");
  if (firstWord.length < 2 || firstWord.length > 24) return null;
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
}

export function parseNamesFromCsv(rawText: string): ParsedCsvResult {
  const rows = parseCsvRows(rawText);
  if (rows.length === 0) {
    return { items: [], hasHeader: false, detectedColumns: [], totalRowsRead: 0 };
  }

  const headerCells = rows[0].map((c) => c.trim().toLowerCase());
  const nameIdx = headerCells.findIndex((h) => NAME_HEADERS.has(h));
  const genderIdx = headerCells.findIndex((h) => GENDER_HEADERS.has(h));
  const originIdx = headerCells.findIndex((h) => ORIGIN_HEADERS.has(h));
  const banglaIdx = headerCells.findIndex((h) => BANGLA_HEADERS.has(h));

  const hasHeader =
    nameIdx !== -1 || genderIdx !== -1 || originIdx !== -1 || banglaIdx !== -1;

  const detectedColumns: string[] = [];
  if (hasHeader) {
    if (nameIdx !== -1) detectedColumns.push("Name");
    if (genderIdx !== -1) detectedColumns.push("Gender");
    if (originIdx !== -1) detectedColumns.push("Origin");
    if (banglaIdx !== -1) detectedColumns.push("Bangla");
  } else {
    detectedColumns.push("Column 1 (Name)");
  }

  const targetNameIdx = nameIdx !== -1 ? nameIdx : 0;
  const startRow = hasHeader ? 1 : 0;

  const byKey = new Map<string, ParsedCsvName>();

  for (let i = startRow; i < rows.length; i++) {
    const r = rows[i];
    const rawName = r[targetNameIdx] ?? "";
    const name = cleanNameToken(rawName);
    if (!name) continue;

    // Skip literal header-like values repeated inside exported CSVs
    if (NAME_HEADERS.has(name.toLowerCase())) continue;

    const gender = genderIdx !== -1 ? parseGenderValue(r[genderIdx]) : undefined;
    const origin = originIdx !== -1 ? parseOriginValue(r[originIdx]) : undefined;
    const banglaRaw = banglaIdx !== -1 ? (r[banglaIdx] || "").trim().slice(0, 60) : "";

    const key = `${name.toLowerCase()}|${gender ?? ""}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        name,
        ...(banglaRaw ? { bangla: banglaRaw } : {}),
        ...(gender ? { gender } : {}),
        ...(origin ? { origin } : {}),
      });
    }
  }

  return {
    items: Array.from(byKey.values()),
    hasHeader,
    detectedColumns,
    totalRowsRead: Math.max(0, rows.length - startRow),
  };
}
