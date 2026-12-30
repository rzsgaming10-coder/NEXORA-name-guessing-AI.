import { runGeminiJsonWithFallback } from "./gemini.ts";

export interface ConstraintPayload {
  gender?: "m" | "f" | "u";
  origin?: string;
  usageStyle?: "nick" | "formal" | "unsure";
  lengthBucket?: "short" | "medium" | "long";
  exactLengthBucket?: "len_2_3" | "len_4" | "len_5" | "len_6" | "len_7" | "len_8p";
  vowelCountBucket?: "v_1" | "v_2" | "v_3" | "v_4p";
  endingType?: "a" | "iy" | "nmrl" | "other";
  lastLetter?: string;
  secondLastLetter?: string;
  alphaBucket?: "a_e" | "f_j" | "k_o" | "p_t" | "u_z";
  firstLetter?: string;
  secondLetter?: string;
  thirdLetter?: string;
  secondIsVowel?: boolean;
  startsWithVowel?: boolean;
  hasRepeatedLetter?: boolean;
  hasDoubleAdjacent?: boolean;
  hasConsecutiveVowels?: boolean;
  requiredLetters?: string[];
  forbiddenLetters?: string[];
  requiredLetterGroups?: string[];
  requiredSubstrings?: string[];
  forbiddenSubstrings?: string[];
  eliminatedNames?: string[];
}

export function cleanEng(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z]/g, "");
}

function hasRepeatedLetter(name: string): boolean {
  const s = cleanEng(name);
  const seen = new Set<string>();
  for (const ch of s) {
    if (seen.has(ch)) return true;
    seen.add(ch);
  }
  return false;
}

function hasDoubleAdjacentLetter(name: string): boolean {
  const s = cleanEng(name);
  for (let i = 1; i < s.length; i++) {
    if (s[i] === s[i - 1]) return true;
  }
  return false;
}

export function matchesConstraints(
  candidate: string,
  c: ConstraintPayload
): boolean {
  const s = cleanEng(candidate);
  if (s.length < 2 || s.length > 24) return false;

  if (c.eliminatedNames?.some((e) => cleanEng(e) === s)) {
    return false;
  }

  if (c.lengthBucket === "short" && s.length > 4) return false;
  if (c.lengthBucket === "medium" && (s.length < 5 || s.length > 6)) return false;
  if (c.lengthBucket === "long" && s.length < 7) return false;

  if (c.exactLengthBucket === "len_2_3" && s.length > 3) return false;
  if (c.exactLengthBucket === "len_4" && s.length !== 4) return false;
  if (c.exactLengthBucket === "len_5" && s.length !== 5) return false;
  if (c.exactLengthBucket === "len_6" && s.length !== 6) return false;
  if (c.exactLengthBucket === "len_7" && s.length !== 7) return false;
  if (c.exactLengthBucket === "len_8p" && s.length < 8) return false;

  if (c.vowelCountBucket) {
    let vCount = 0;
    for (const ch of s) {
      if (ch === "a" || ch === "e" || ch === "i" || ch === "o" || ch === "u") {
        vCount++;
      }
    }
    if (c.vowelCountBucket === "v_1" && vCount > 1) return false;
    if (c.vowelCountBucket === "v_2" && vCount !== 2) return false;
    if (c.vowelCountBucket === "v_3" && vCount !== 3) return false;
    if (c.vowelCountBucket === "v_4p" && vCount < 4) return false;
  }

  const last = s.charAt(s.length - 1);
  if (c.endingType === "a" && last !== "a") return false;
  if (c.endingType === "iy" && last !== "i" && last !== "y") return false;
  if (c.endingType === "nmrl" && !/[nmrl]/.test(last)) return false;
  if (c.endingType === "other" && /[aiynmrl]/.test(last)) return false;

  if (c.lastLetter && last !== c.lastLetter.toLowerCase()) return false;
  if (
    c.secondLastLetter &&
    (s.length < 2 || s.charAt(s.length - 2) !== c.secondLastLetter.toLowerCase())
  ) {
    return false;
  }

  const first = s.charAt(0).toUpperCase();
  const code = first.charCodeAt(0);
  if (c.alphaBucket === "a_e" && (code < 65 || code > 69)) return false;
  if (c.alphaBucket === "f_j" && (code < 70 || code > 74)) return false;
  if (c.alphaBucket === "k_o" && (code < 75 || code > 79)) return false;
  if (c.alphaBucket === "p_t" && (code < 80 || code > 84)) return false;
  if (c.alphaBucket === "u_z" && (code < 85 || code > 90)) return false;

  if (c.firstLetter && first !== c.firstLetter.toUpperCase()) return false;

  const second = s.charAt(1);
  if (c.secondLetter && second !== c.secondLetter.toLowerCase()) return false;
  if (c.thirdLetter && s.charAt(2) !== c.thirdLetter.toLowerCase()) return false;
  if (c.secondIsVowel !== undefined) {
    const isV = /[aeiou]/.test(second);
    if (c.secondIsVowel && !isV) return false;
    if (!c.secondIsVowel && isV) return false;
  }

  const startsVowel = /[aeiou]/.test(s.charAt(0));
  if (c.startsWithVowel === true && !startsVowel) return false;
  if (c.startsWithVowel === false && startsVowel) return false;

  const rep = hasRepeatedLetter(s);
  if (c.hasRepeatedLetter === true && !rep) return false;
  if (c.hasRepeatedLetter === false && rep) return false;

  const dbl = hasDoubleAdjacentLetter(s);
  if (c.hasDoubleAdjacent === true && !dbl) return false;
  if (c.hasDoubleAdjacent === false && dbl) return false;

  const vowelPair = /[aeiou]{2}/.test(s);
  if (c.hasConsecutiveVowels === true && !vowelPair) return false;
  if (c.hasConsecutiveVowels === false && vowelPair) return false;

  for (const ch of c.requiredLetters ?? []) {
    if (!s.includes(ch.toLowerCase())) return false;
  }
  for (const ch of c.forbiddenLetters ?? []) {
    if (s.includes(ch.toLowerCase())) return false;
  }
  for (const group of c.requiredLetterGroups ?? []) {
    const chars = group.toLowerCase().split("");
    if (!chars.some((ch) => s.includes(ch))) return false;
  }
  for (const sub of c.requiredSubstrings ?? []) {
    if (!s.includes(sub.toLowerCase())) return false;
  }
  for (const sub of c.forbiddenSubstrings ?? []) {
    if (s.includes(sub.toLowerCase())) return false;
  }

  return true;
}

function sanitizeConstraints(raw: unknown): ConstraintPayload {
  const r = (raw ?? {}) as ConstraintPayload;
  const exactLens = new Set([
    "len_2_3",
    "len_4",
    "len_5",
    "len_6",
    "len_7",
    "len_8p",
  ]);
  return {
    gender: r.gender === "m" || r.gender === "f" ? r.gender : "u",
    origin: typeof r.origin === "string" ? r.origin.slice(0, 20) : undefined,
    usageStyle:
      r.usageStyle === "nick" || r.usageStyle === "formal"
        ? r.usageStyle
        : undefined,
    lengthBucket:
      r.lengthBucket === "short" ||
      r.lengthBucket === "medium" ||
      r.lengthBucket === "long"
        ? r.lengthBucket
        : undefined,
    exactLengthBucket:
      typeof r.exactLengthBucket === "string" && exactLens.has(r.exactLengthBucket)
        ? (r.exactLengthBucket as ConstraintPayload["exactLengthBucket"])
        : undefined,
    vowelCountBucket:
      r.vowelCountBucket === "v_1" ||
      r.vowelCountBucket === "v_2" ||
      r.vowelCountBucket === "v_3" ||
      r.vowelCountBucket === "v_4p"
        ? r.vowelCountBucket
        : undefined,
    endingType:
      r.endingType === "a" ||
      r.endingType === "iy" ||
      r.endingType === "nmrl" ||
      r.endingType === "other"
        ? r.endingType
        : undefined,
    lastLetter:
      typeof r.lastLetter === "string" && /^[A-Za-z]$/.test(r.lastLetter)
        ? r.lastLetter.toUpperCase()
        : undefined,
    secondLastLetter:
      typeof r.secondLastLetter === "string" && /^[A-Za-z]$/.test(r.secondLastLetter)
        ? r.secondLastLetter.toUpperCase()
        : undefined,
    alphaBucket:
      r.alphaBucket === "a_e" ||
      r.alphaBucket === "f_j" ||
      r.alphaBucket === "k_o" ||
      r.alphaBucket === "p_t" ||
      r.alphaBucket === "u_z"
        ? r.alphaBucket
        : undefined,
    firstLetter:
      typeof r.firstLetter === "string" && /^[A-Za-z]$/.test(r.firstLetter)
        ? r.firstLetter.toUpperCase()
        : undefined,
    secondLetter:
      typeof r.secondLetter === "string" && /^[A-Za-z]$/.test(r.secondLetter)
        ? r.secondLetter.toUpperCase()
        : undefined,
    thirdLetter:
      typeof r.thirdLetter === "string" && /^[A-Za-z]$/.test(r.thirdLetter)
        ? r.thirdLetter.toUpperCase()
        : undefined,
    secondIsVowel:
      typeof r.secondIsVowel === "boolean" ? r.secondIsVowel : undefined,
    startsWithVowel:
      typeof r.startsWithVowel === "boolean" ? r.startsWithVowel : undefined,
    hasRepeatedLetter:
      typeof r.hasRepeatedLetter === "boolean"
        ? r.hasRepeatedLetter
        : undefined,
    hasDoubleAdjacent:
      typeof r.hasDoubleAdjacent === "boolean"
        ? r.hasDoubleAdjacent
        : undefined,
    hasConsecutiveVowels:
      typeof r.hasConsecutiveVowels === "boolean"
        ? r.hasConsecutiveVowels
        : undefined,
    requiredLetters: Array.isArray(r.requiredLetters)
      ? r.requiredLetters
          .filter((l) => typeof l === "string" && /^[a-zA-Z]$/.test(l))
          .slice(0, 20)
      : [],
    forbiddenLetters: Array.isArray(r.forbiddenLetters)
      ? r.forbiddenLetters
          .filter((l) => typeof l === "string" && /^[a-zA-Z]$/.test(l))
          .slice(0, 26)
      : [],
    requiredLetterGroups: Array.isArray(r.requiredLetterGroups)
      ? r.requiredLetterGroups
          .filter((g) => typeof g === "string" && /^[a-zA-Z]{2,5}$/.test(g))
          .slice(0, 6)
      : [],
    requiredSubstrings: Array.isArray(r.requiredSubstrings)
      ? r.requiredSubstrings
          .filter((s) => typeof s === "string" && /^[a-zA-Z]{2,5}$/.test(s))
          .slice(0, 8)
      : [],
    forbiddenSubstrings: Array.isArray(r.forbiddenSubstrings)
      ? r.forbiddenSubstrings
          .filter((s) => typeof s === "string" && /^[a-zA-Z]{2,5}$/.test(s))
          .slice(0, 8)
      : [],
    eliminatedNames: Array.isArray(r.eliminatedNames)
      ? r.eliminatedNames.filter((n) => typeof n === "string").slice(-50)
      : [],
  };
}

function describeConstraints(c: ConstraintPayload): string {
  const lines: string[] = [];
  if (c.gender === "m") lines.push("- Gender preference: Male / Boy's name");
  else if (c.gender === "f") lines.push("- Gender preference: Female / Girl's name");
  else lines.push("- Gender preference: Any / Unisex");

  if (c.origin === "muslim") {
    lines.push("- Soft tradition hint: Muslim / Arabic-origin (do NOT exclude matching names if unsure)");
  } else if (c.origin === "hindu") {
    lines.push("- Soft tradition hint: Hindu / Sanskrit-origin (do NOT exclude matching names if unsure)");
  } else if (c.origin === "bangla") {
    lines.push("- Soft tradition hint: Bangla / Bengali nickname or nature name");
  }

  if (c.usageStyle === "nick") {
    lines.push("- Soft style hint: Usually a short nickname (daak-nam)");
  } else if (c.usageStyle === "formal") {
    lines.push("- Soft style hint: Usually a full formal name");
  }

  if (c.lengthBucket === "short") lines.push("- English letter count: 2 to 4 letters ONLY");
  if (c.lengthBucket === "medium") lines.push("- English letter count: 5 to 6 letters ONLY");
  if (c.lengthBucket === "long") lines.push("- English letter count: 7 or more letters ONLY");

  if (c.exactLengthBucket === "len_2_3") lines.push("- Exact length: 2 or 3 letters ONLY");
  if (c.exactLengthBucket === "len_4") lines.push("- Exact length: 4 letters ONLY");
  if (c.exactLengthBucket === "len_5") lines.push("- Exact length: 5 letters ONLY");
  if (c.exactLengthBucket === "len_6") lines.push("- Exact length: 6 letters ONLY");
  if (c.exactLengthBucket === "len_7") lines.push("- Exact length: 7 letters ONLY");
  if (c.exactLengthBucket === "len_8p") lines.push("- Exact length: 8 or more letters ONLY");

  if (c.vowelCountBucket === "v_1") lines.push("- Total vowel count (A,E,I,O,U): EXACTLY 1 vowel");
  if (c.vowelCountBucket === "v_2") lines.push("- Total vowel count (A,E,I,O,U): EXACTLY 2 vowels");
  if (c.vowelCountBucket === "v_3") lines.push("- Total vowel count (A,E,I,O,U): EXACTLY 3 vowels");
  if (c.vowelCountBucket === "v_4p") lines.push("- Total vowel count (A,E,I,O,U): 4 or more vowels");

  if (c.endingType === "a") lines.push("- MUST end with letter 'a'");
  if (c.endingType === "iy") lines.push("- MUST end with letter 'i' or 'y'");
  if (c.endingType === "nmrl") lines.push("- MUST end with one of: 'n', 'm', 'r', 'l'");
  if (c.endingType === "other") lines.push("- MUST NOT end with a, i, y, n, m, r, or l");
  if (c.lastLetter) lines.push(`- Exact LAST letter MUST be '${c.lastLetter.toUpperCase()}'`);
  if (c.secondLastLetter) lines.push(`- Exact SECOND-TO-LAST letter MUST be '${c.secondLastLetter.toUpperCase()}'`);

  if (c.alphaBucket === "a_e") lines.push("- First letter MUST be in range A to E");
  if (c.alphaBucket === "f_j") lines.push("- First letter MUST be in range F to J");
  if (c.alphaBucket === "k_o") lines.push("- First letter MUST be in range K to O");
  if (c.alphaBucket === "p_t") lines.push("- First letter MUST be in range P to T");
  if (c.alphaBucket === "u_z") lines.push("- First letter MUST be in range U to Z");

  if (c.firstLetter) lines.push(`- Exact FIRST letter MUST be '${c.firstLetter.toUpperCase()}'`);
  if (c.secondLetter) lines.push(`- Exact SECOND letter MUST be '${c.secondLetter.toUpperCase()}'`);
  if (c.thirdLetter) lines.push(`- Exact THIRD letter MUST be '${c.thirdLetter.toUpperCase()}'`);
  if (c.secondIsVowel === true) lines.push("- SECOND letter MUST be a vowel (A, E, I, O, U)");
  if (c.secondIsVowel === false) lines.push("- SECOND letter MUST be a consonant");

  if (c.startsWithVowel === true) lines.push("- MUST start with a vowel (A, E, I, O, U)");
  if (c.startsWithVowel === false) lines.push("- MUST start with a consonant");
  if (c.hasRepeatedLetter === true) lines.push("- MUST have at least one repeated letter somewhere");
  if (c.hasRepeatedLetter === false) lines.push("- ALL letters MUST be unique (no repeated letter)");
  if (c.hasDoubleAdjacent === true) lines.push("- MUST have two identical letters side-by-side (e.g. bb, nn, ee, mm, ll, dd)");
  if (c.hasDoubleAdjacent === false) lines.push("- MUST NOT have two identical letters side-by-side");
  if (c.hasConsecutiveVowels === true) lines.push("- MUST have two vowels side-by-side (e.g. ai, ia, ea, ee, oo, ou)");
  if (c.hasConsecutiveVowels === false) lines.push("- MUST NOT have two vowels side-by-side");

  if (c.requiredLetters?.length) {
    lines.push(`- MUST contain ALL of these letters: ${c.requiredLetters.map((l) => l.toUpperCase()).join(", ")}`);
  }
  if (c.forbiddenLetters?.length) {
    lines.push(`- MUST NOT contain ANY of these letters: ${c.forbiddenLetters.map((l) => l.toUpperCase()).join(", ")}`);
  }
  if (c.requiredLetterGroups?.length) {
    for (const group of c.requiredLetterGroups) {
      lines.push(`- MUST contain at least one of: ${group.toUpperCase().split("").join(" or ")}`);
    }
  }
  if (c.requiredSubstrings?.length) {
    lines.push(`- MUST contain ALL of these letter groups: ${c.requiredSubstrings.map((s) => s.toUpperCase()).join(", ")}`);
  }
  if (c.forbiddenSubstrings?.length) {
    lines.push(`- MUST NOT contain ANY of these letter groups: ${c.forbiddenSubstrings.map((s) => s.toUpperCase()).join(", ")}`);
  }
  if (c.eliminatedNames?.length) {
    lines.push(`- ALREADY GUESSED & WRONG (NEVER output these): ${c.eliminatedNames.join(", ")}`);
  }

  return lines.join("\n");
}

const FINAL_GUESS_SCHEMA = {
  type: "object",
  properties: {
    candidates: {
      type: "array",
      items: { type: "string" },
      description:
        "Ordered best-to-least-likely list of up to 15 real human first names (English spelling, properly capitalized) that strictly satisfy EVERY rule.",
    },
  },
  required: ["candidates"],
};

const CLASSIFY_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          gender: { type: "string", enum: ["m", "f", "u"] },
          origin: {
            type: "string",
            enum: ["muslim", "hindu", "bangla", "modern"],
          },
        },
        required: ["name", "gender", "origin"],
      },
    },
  },
  required: ["items"],
};

export interface HandlerResult {
  status: number;
  payload: Record<string, unknown>;
}

/**
 * Safely reads a JSON body in both Express (pre-parsed req.body) and
 * Vercel Node.js serverless environments (pre-parsed object, string, or raw stream).
 */
export async function readJsonBody(req: any): Promise<Record<string, unknown>> {
  if (req?.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req?.body === "string") {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (Buffer.isBuffer(req?.body)) {
    try {
      return JSON.parse(req.body.toString("utf8")) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (req && typeof req.on === "function") {
    const MAX_BYTES = 6 * 1024 * 1024;
    const chunks: Buffer[] = [];
    let total = 0;
    await new Promise<void>((resolve, reject) => {
      req.on("data", (chunk: Buffer | string) => {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += buf.length;
        if (total > MAX_BYTES) {
          reject(new Error("Payload too large."));
          return;
        }
        chunks.push(buf);
      });
      req.on("end", () => resolve());
      req.on("error", (err: unknown) => reject(err));
    });
    if (chunks.length === 0) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

export async function handleFinalGuessRequest(
  rawBody: unknown
): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    const constraints = sanitizeConstraints(body.constraints);

    // Full list of ALL unique names across the entire database (built-in + custom/bulk)
    const rawFullDb: string[] = Array.isArray(body.fullDatabase)
      ? body.fullDatabase.filter(
          (n: unknown): n is string => typeof n === "string" && n.trim().length >= 2
        )
      : [];
    const uniqueFullDb = Array.from(new Set(rawFullDb.map((n) => n.trim()))).slice(
      0,
      50000
    );

    // Pre-compute EVERY exact spelling match across the ENTIRE database
    // (zero category or gender tag filtering — checks every single name!)
    const exactFromFullDb = uniqueFullDb.filter((nm) =>
      matchesConstraints(nm, constraints)
    );

    // Also include any strictMatches / customMatches explicitly sent by the client
    const rawCustom: string[] = Array.isArray(body.customMatches)
      ? body.customMatches.filter(
          (n: unknown): n is string => typeof n === "string" && n.trim().length >= 2
        )
      : [];

    const exactSet = new Set<string>();
    const verifiedExactPool: string[] = [];
    for (const nm of [...rawCustom, ...exactFromFullDb]) {
      const k = cleanEng(nm);
      if (!k || exactSet.has(k)) continue;
      if (matchesConstraints(nm, constraints)) {
        exactSet.add(k);
        verifiedExactPool.push(nm);
      }
    }

    const rulesText = describeConstraints(constraints);
    const promptExactSlice = verifiedExactPool.slice(0, 400);
    const exactSection =
      verifiedExactPool.length > 0
        ? `\nEXACT SPELLING MATCHES FROM THE ENTIRE DATABASE (${verifiedExactPool.length} total matches across ${uniqueFullDb.length} names — checked without category limits):\n${promptExactSlice.join(", ")}${verifiedExactPool.length > promptExactSlice.length ? ` (showing top ${promptExactSlice.length})` : ""}\n`
        : "\nEXACT SPELLING MATCHES FROM DATABASE: 0 names matched every single spelling rule — inspect close spelling variants (e.g. Shakib/Sakib, Farjana/Farzana, Zayed/Jayed) AND suggest real names outside the database!\n";

    // Keep Gemini prompt compact & fast when database exceeds 2,500 names
    let fullDbSection = "";
    if (uniqueFullDb.length > 0 && uniqueFullDb.length <= 2500) {
      fullDbSection = `\nCOMPLETE DATABASE SNAPSHOT (${uniqueFullDb.length} total names, all categories combined):\n${uniqueFullDb.join(", ")}\n`;
    } else if (verifiedExactPool.length === 0 && constraints.firstLetter) {
      const targetFirst = constraints.firstLetter.toUpperCase();
      const closeSample = uniqueFullDb
        .filter((nm) => cleanEng(nm).charAt(0).toUpperCase() === targetFirst)
        .slice(0, 300);
      if (closeSample.length > 0) {
        fullDbSection = `\nSAME FIRST-LETTER CANDIDATES FROM FULL DATABASE (scanned all ${uniqueFullDb.length} names):\n${closeSample.join(", ")}\n`;
      }
    }

    const { data, modelUsed } = await runGeminiJsonWithFallback<{
      candidates: string[];
    }>({
      input: `You are finalizing a Bangladeshi name-guessing game (NEXORA). Carefully check ALL user answers and EVERY name across the COMPLETE database (not restricted by category tags!). Return an ordered list of up to 15 REAL human first names (most likely FIRST) that STRICTLY obey EVERY single spelling rule below — prioritizing real matches from the database AND including better real Bangladeshi/global names outside the database if appropriate.\n\nSTRICT RULES:\n${rulesText}${exactSection}${fullDbSection}\nDouble-check first letter, second letter, last letter, exact length, double letters, required letters, and forbidden letters for every single name you output! Return JSON only.`,
      systemInstruction:
        "You are an expert Bangladeshi & global name dictionary (familiar with Forebears.io Bangladesh forenames, Muslim, Hindu, Christian, Bangla nicknames, and modern names). Never discard a name because of an uncertain category tag — inspect every single name against the user's actual spelling answers. Every returned name MUST 100% obey every hard spelling constraint.",
      schema: FINAL_GUESS_SCHEMA,
    });

    const rawList = Array.isArray(data?.candidates) ? data.candidates : [];
    const seen = new Set<string>();
    const dbMatchedAiPicks: string[] = [];
    const outsideAiPicks: string[] = [];

    // Prioritize AI picks that ALSO strictly exist in the user's database first!
    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      const key = cleanEng(trimmed);
      if (!key || seen.has(key)) continue;
      if (matchesConstraints(trimmed, constraints)) {
        seen.add(key);
        const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
        if (exactSet.has(key)) {
          dbMatchedAiPicks.push(cap);
        } else {
          outsideAiPicks.push(cap);
        }
      }
    }

    const verified: string[] = [...dbMatchedAiPicks, ...outsideAiPicks];

    // Append any remaining exact DB matches so stepping through guesses costs 0 extra API calls!
    for (const item of verifiedExactPool) {
      const key = cleanEng(item);
      if (!key || seen.has(key)) continue;
      if (matchesConstraints(item, constraints)) {
        seen.add(key);
        verified.push(item.charAt(0).toUpperCase() + item.slice(1));
      }
    }

    return {
      status: 200,
      payload: {
        candidates: verified,
        totalScanned: uniqueFullDb.length,
        exactMatchCount: verifiedExactPool.length,
        modelUsed,
      },
    };
  } catch (err) {
    console.error("NEXORA final-guess error:", err);
    const errObj = err as { status?: number; message?: string };
    return {
      status: errObj?.status || 500,
      payload: {
        error: errObj?.message || "Could not finalize AI guess.",
      },
    };
  }
}

export async function handleClassifyRequest(
  rawBody: unknown
): Promise<HandlerResult> {
  try {
    const body = (rawBody ?? {}) as Record<string, unknown>;
    const rawNames: string[] = Array.isArray(body.names)
      ? body.names
          .filter((n: unknown): n is string => typeof n === "string")
          .map((n: string) => n.trim())
          .filter((n: string) => n.length >= 2 && n.length <= 24)
      : [];
    const names = Array.from(
      new Map(rawNames.map((nm) => [cleanEng(nm), nm])).values()
    ).slice(0, 200);

    if (names.length === 0) {
      return {
        status: 400,
        payload: { error: "No valid names provided to classify." },
      };
    }

    const { data, modelUsed } = await runGeminiJsonWithFallback<{
      items: Array<{
        name: string;
        gender: "m" | "f" | "u";
        origin: "muslim" | "hindu" | "bangla" | "modern";
      }>;
    }>({
      input: `Classify each Bangladeshi / South Asian / global first name below with its typical gender ("m" = male, "f" = female, "u" = unisex or title/prefix) and primary origin ("muslim", "hindu", "bangla", or "modern").\n\nNAMES:\n${names.join(", ")}\n\nReturn JSON only.`,
      systemInstruction:
        "You are an expert Bangladeshi name classifier (familiar with Muslim, Hindu, Bangla nickname, Christian, and modern names in Bangladesh). Classify every single name accurately.",
      schema: CLASSIFY_SCHEMA,
    });

    const byKey = new Map<
      string,
      { gender: "m" | "f" | "u"; origin: "muslim" | "hindu" | "bangla" | "modern" }
    >();
    for (const row of data?.items ?? []) {
      const k = cleanEng(row?.name || "");
      if (!k) continue;
      const gender =
        row.gender === "m" || row.gender === "f" || row.gender === "u"
          ? row.gender
          : "u";
      const origin =
        row.origin === "muslim" ||
        row.origin === "hindu" ||
        row.origin === "bangla" ||
        row.origin === "modern"
          ? row.origin
          : "bangla";
      byKey.set(k, { gender, origin });
    }

    const classified = names.map((nm) => {
      const hit = byKey.get(cleanEng(nm));
      return {
        name: nm.charAt(0).toUpperCase() + nm.slice(1),
        gender: hit?.gender ?? "u",
        origin: hit?.origin ?? "bangla",
      };
    });

    return {
      status: 200,
      payload: { items: classified, modelUsed },
    };
  } catch (err) {
    console.error("NEXORA classify error:", err);
    const errObj = err as { status?: number; message?: string };
    return {
      status: errObj?.status || 500,
      payload: {
        error: errObj?.message || "Could not auto-detect name details.",
      },
    };
  }
}
