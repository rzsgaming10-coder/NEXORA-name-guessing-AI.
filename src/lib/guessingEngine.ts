import { NameEntry } from "../data/bdNamesIndex";
import {
  AnswerValue,
  Clue,
  EngineDecision,
  EngineState,
  Language,
} from "../types/game";
import { generateSpellingVariants } from "./spellingVariants";

export interface ChoiceOption {
  value: string;
  label: Record<Language, string>;
}

export interface QuestionDef {
  id: string;
  kind: "choice" | "yesno";
  priority: number;
  softOnly?: boolean; // Never hard-eliminates names! Only adjusts ranking / informs AI.
  clueLabel: Record<Language, string>;
  text: Record<Language, string>;
  options?: ChoiceOption[];
  test?: (n: NameEntry) => boolean;
  matchChoice?: (n: NameEntry, chosenValue: string) => boolean;
  skipIf?: (state: EngineState) => boolean;
}

export interface HardConstraints {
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
  requiredLetters: string[];
  forbiddenLetters: string[];
  requiredLetterGroups: string[];
  requiredSubstrings: string[];
  forbiddenSubstrings: string[];
  eliminatedNames: string[];
}

const ENG_VOWELS = new Set(["a", "e", "i", "o", "u"]);

export function cleanEng(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z]/g, "");
}

function getFirstLetter(name: string): string {
  return cleanEng(name).charAt(0).toUpperCase();
}

function getSecondLetter(name: string): string {
  return cleanEng(name).charAt(1).toUpperCase();
}

function getThirdLetter(name: string): string {
  return cleanEng(name).charAt(2).toUpperCase();
}

function getLastLetter(name: string): string {
  const s = cleanEng(name);
  return s.charAt(s.length - 1).toUpperCase();
}

function getSecondLastLetter(name: string): string {
  const s = cleanEng(name);
  return s.length >= 2 ? s.charAt(s.length - 2).toUpperCase() : "";
}

function getVowelCountBucket(name: string): "v_1" | "v_2" | "v_3" | "v_4p" {
  const s = cleanEng(name);
  let count = 0;
  for (const ch of s) {
    if (ENG_VOWELS.has(ch)) count++;
  }
  if (count <= 1) return "v_1";
  if (count === 2) return "v_2";
  if (count === 3) return "v_3";
  return "v_4p";
}

function hasConsecutiveVowels(name: string): boolean {
  return /[aeiou]{2}/.test(cleanEng(name));
}

function getLengthBucket(name: string): "short" | "medium" | "long" {
  const len = cleanEng(name).length;
  if (len <= 4) return "short";
  if (len <= 6) return "medium";
  return "long";
}

function getExactLengthBucket(name: string): string {
  const len = cleanEng(name).length;
  if (len <= 3) return "len_2_3";
  if (len === 4) return "len_4";
  if (len === 5) return "len_5";
  if (len === 6) return "len_6";
  if (len === 7) return "len_7";
  return "len_8p";
}

function getEndingType(name: string): "a" | "iy" | "nmrl" | "other" {
  const s = cleanEng(name);
  const last = s.charAt(s.length - 1);
  if (last === "a") return "a";
  if (last === "i" || last === "y") return "iy";
  if (last === "n" || last === "m" || last === "r" || last === "l") return "nmrl";
  return "other";
}

function getAlphaBucket(name: string): string {
  const code = getFirstLetter(name).charCodeAt(0);
  if (code >= 65 && code <= 69) return "a_e";
  if (code >= 70 && code <= 74) return "f_j";
  if (code >= 75 && code <= 79) return "k_o";
  if (code >= 80 && code <= 84) return "p_t";
  return "u_z";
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

// ---------------------------------------------------------------------------
// Strong Question Bank — scans the ENTIRE database (no category gatekeeping!)
// Bangla questions, English spellings & UI labels!
// ---------------------------------------------------------------------------
export const QUESTION_BANK: QuestionDef[] = [
  {
    id: "q_gender",
    kind: "choice",
    priority: 1,
    clueLabel: { bangla: "Gender", banglish: "Gender", english: "Gender" },
    text: {
      bangla: "নামটি কি ছেলেদের নাম, নাকি মেয়েদের নাম?",
      banglish: "নামটি কি ছেলেদের নাম, নাকি মেয়েদের নাম?",
      english: "Is it a boy's name or a girl's name?",
    },
    options: [
      { value: "m", label: { bangla: "Boy", banglish: "Boy", english: "Boy" } },
      { value: "f", label: { bangla: "Girl", banglish: "Girl", english: "Girl" } },
      {
        value: "u",
        label: {
          bangla: "Unisex / Not sure",
          banglish: "Unisex / Not sure",
          english: "Unisex / Not sure",
        },
      },
    ],
    matchChoice: (n, v) => {
      if (v === "u") return true;
      return n.gender === v || n.gender === "u";
    },
  },
  {
    id: "q_alpha_bucket",
    kind: "choice",
    priority: 2,
    clueLabel: { bangla: "Starts with", banglish: "Starts with", english: "Starts with" },
    text: {
      bangla: "ইংরেজি বানানে নামটি কোন অক্ষর-গ্রুপে শুরু হয়?",
      banglish: "ইংরেজি বানানে নামটি কোন অক্ষর-গ্রুপে শুরু হয়?",
      english: "Which letter group does the English spelling start with?",
    },
    options: [
      { value: "a_e", label: { bangla: "A – E", banglish: "A – E", english: "A – E" } },
      { value: "f_j", label: { bangla: "F – J", banglish: "F – J", english: "F – J" } },
      { value: "k_o", label: { bangla: "K – O", banglish: "K – O", english: "K – O" } },
      { value: "p_t", label: { bangla: "P – T", banglish: "P – T", english: "P – T" } },
      { value: "u_z", label: { bangla: "U – Z", banglish: "U – Z", english: "U – Z" } },
    ],
    matchChoice: (n, v) => getAlphaBucket(n.name) === v,
  },
  {
    id: "q_exact_len",
    kind: "choice",
    priority: 3,
    clueLabel: { bangla: "Letters", banglish: "Letters", english: "Letters" },
    text: {
      bangla: "ইংরেজি বানানে ঠিক কয়টি অক্ষর (letters) আছে?",
      banglish: "ইংরেজি বানানে ঠিক কয়টি অক্ষর (letters) আছে?",
      english: "How many exact letters are in the English spelling?",
    },
    options: [
      { value: "len_2_3", label: { bangla: "2–3 letters (Joy, Mim)", banglish: "2–3 letters (Joy, Mim)", english: "2–3 letters (Joy, Mim)" } },
      { value: "len_4", label: { bangla: "4 letters (Rony, Arif)", banglish: "4 letters (Rony, Arif)", english: "4 letters (Rony, Arif)" } },
      { value: "len_5", label: { bangla: "5 letters (Rahim, Anika)", banglish: "5 letters (Rahim, Anika)", english: "5 letters (Rahim, Anika)" } },
      { value: "len_6", label: { bangla: "6 letters (Tanvir, Nusrat)", banglish: "6 letters (Tanvir, Nusrat)", english: "6 letters (Tanvir, Nusrat)" } },
      { value: "len_7", label: { bangla: "7 letters (Farhana, Ibrahim)", banglish: "7 letters (Farhana, Ibrahim)", english: "7 letters (Farhana, Ibrahim)" } },
      { value: "len_8p", label: { bangla: "8+ letters (Abdullah, Jannatul)", banglish: "8+ letters (Abdullah, Jannatul)", english: "8+ letters (Abdullah, Jannatul)" } },
    ],
    matchChoice: (n, v) => getExactLengthBucket(n.name) === v,
  },
  {
    id: "q_ending",
    kind: "choice",
    priority: 4,
    clueLabel: { bangla: "Ending", banglish: "Ending", english: "Ending" },
    text: {
      bangla: "ইংরেজি বানানের একদম শেষে কোন অক্ষরটি আছে?",
      banglish: "ইংরেজি বানানের একদম শেষে কোন অক্ষরটি আছে?",
      english: "What letter does the English spelling end with?",
    },
    options: [
      { value: "a", label: { bangla: "Ends with A (Rana, Anika)", banglish: "Ends with A (Rana, Anika)", english: "Ends with A (Rana, Anika)" } },
      { value: "iy", label: { bangla: "Ends with I / Y (Sumi, Rony)", banglish: "Ends with I / Y (Sumi, Rony)", english: "Ends with I / Y (Sumi, Rony)" } },
      { value: "nmrl", label: { bangla: "Ends with N / M / R / L", banglish: "Ends with N / M / R / L", english: "Ends with N / M / R / L" } },
      { value: "other", label: { bangla: "Other letter (Arif, Nusrat, Joy)", banglish: "Other letter (Arif, Nusrat, Joy)", english: "Other letter (Arif, Nusrat, Joy)" } },
    ],
    matchChoice: (n, v) => getEndingType(n.name) === v,
  },
  // SOFT origin hint: informs ranking & AI, NEVER deletes names from the database!
  {
    id: "q_origin",
    kind: "choice",
    priority: 5,
    softOnly: true,
    clueLabel: { bangla: "Origin", banglish: "Origin", english: "Origin" },
    text: {
      bangla: "নামটি সাধারণত কোন ধারার? (এটি শুধু হিন্ট, পুরো ডাটাবেস চেক হবে)",
      banglish: "নামটি সাধারণত কোন ধারার? (এটি শুধু হিন্ট, পুরো ডাটাবেস চেক হবে)",
      english: "Which tradition is this name usually from? (Soft hint only)",
    },
    options: [
      { value: "muslim", label: { bangla: "Muslim / Arabic", banglish: "Muslim / Arabic", english: "Muslim / Arabic" } },
      { value: "hindu", label: { bangla: "Hindu / Sanskrit", banglish: "Hindu / Sanskrit", english: "Hindu / Sanskrit" } },
      { value: "bangla", label: { bangla: "Bangla / Nickname", banglish: "Bangla / Nickname", english: "Bangla / Nickname" } },
      { value: "other", label: { bangla: "Modern / Other / Skip", banglish: "Modern / Other / Skip", english: "Modern / Other / Skip" } },
    ],
    matchChoice: (n, v) => {
      if (v === "other") return true;
      if (v === "bangla") return n.origin === "bangla" || n.nick;
      return n.origin === v;
    },
  },
  // Super-strong structural spelling questions
  {
    id: "q_vowel_count",
    kind: "choice",
    priority: 6,
    clueLabel: { bangla: "Vowels", banglish: "Vowels", english: "Vowels" },
    text: {
      bangla: "ইংরেজি বানানে মোট কয়টি Vowel (A, E, I, O, U) আছে?",
      banglish: "ইংরেজি বানানে মোট কয়টি Vowel (A, E, I, O, U) আছে?",
      english: "How many vowels (A, E, I, O, U) are in the English spelling?",
    },
    options: [
      { value: "v_1", label: { bangla: "1 vowel (Joy, Mim, Rony)", banglish: "1 vowel (Joy, Mim, Rony)", english: "1 vowel (Joy, Mim, Rony)" } },
      { value: "v_2", label: { bangla: "2 vowels (Arif, Nusrat, Rahim)", banglish: "2 vowels (Arif, Nusrat, Rahim)", english: "2 vowels (Arif, Nusrat, Rahim)" } },
      { value: "v_3", label: { bangla: "3 vowels (Anika, Farhana, Nadia)", banglish: "3 vowels (Anika, Farhana, Nadia)", english: "3 vowels (Anika, Farhana, Nadia)" } },
      { value: "v_4p", label: { bangla: "4+ vowels (Anowara, Oishee, Touhidul)", banglish: "4+ vowels (Anowara, Oishee, Touhidul)", english: "4+ vowels (Anowara, Oishee, Touhidul)" } },
    ],
    matchChoice: (n, v) => getVowelCountBucket(n.name) === v,
  },
  {
    id: "has_consecutive_vowels",
    kind: "yesno",
    priority: 8,
    clueLabel: { bangla: "Vowel pair", banglish: "Vowel pair", english: "Vowel pair" },
    text: {
      bangla: "বানানে কি পাশাপাশি দুইটি Vowel আছে? (যেমন: ai, ia, ea, ee, oo, ou — Siam, Tania, Saiful)",
      banglish: "বানানে কি পাশাপাশি দুইটি Vowel আছে? (যেমন: ai, ia, ea, ee, oo, ou — Siam, Tania, Saiful)",
      english: "Are there two vowels side-by-side (e.g. ai, ia, ea, ee, oo, ou)?",
    },
    test: (n) => hasConsecutiveVowels(n.name),
    skipIf: (s) => s.answers.q_vowel_count === "v_1",
  },
  {
    id: "second_vowel",
    kind: "yesno",
    priority: 9,
    clueLabel: { bangla: "2nd letter vowel", banglish: "2nd letter vowel", english: "2nd letter vowel" },
    text: {
      bangla: "ইংরেজি বানানের ২য় অক্ষরটি কি Vowel (A, E, I, O, U)? (যেমন: Rahim, Tania)",
      banglish: "ইংরেজি বানানের ২য় অক্ষরটি কি Vowel (A, E, I, O, U)? (যেমন: Rahim, Tania)",
      english: "Is the 2nd letter a vowel (A, E, I, O, U)?",
    },
    test: (n) => ENG_VOWELS.has(cleanEng(n.name).charAt(1)),
    skipIf: (s) => Boolean(s.answers.dyn_second_letter),
  },
  {
    id: "has_double_adjacent",
    kind: "yesno",
    priority: 9,
    clueLabel: { bangla: "Double letter", banglish: "Double letter", english: "Double letter" },
    text: {
      bangla: "বানানে কি একই অক্ষর পরপর দুইবার আছে? (যেমন: Sabbir, Jannat, Abdullah)",
      banglish: "বানানে কি একই অক্ষর পরপর দুইবার আছে? (যেমন: Sabbir, Jannat, Abdullah)",
      english: "Does the spelling have two identical letters side-by-side (e.g. bb, nn, ll)?",
    },
    test: (n) => hasDoubleAdjacentLetter(n.name),
    skipIf: (s) => s.answers.has_repeated === "no",
  },
  {
    id: "has_repeated",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Repeated letter", banglish: "Repeated letter", english: "Repeated letter" },
    text: {
      bangla: "ইংরেজি বানানে কি কোনো একটি অক্ষর একের বেশি বার আছে?",
      banglish: "ইংরেজি বানানে কি কোনো একটি অক্ষর একের বেশি বার আছে?",
      english: "Does any letter appear more than once in the spelling?",
    },
    test: (n) => hasRepeatedLetter(n.name),
  },
  {
    id: "q_usage",
    kind: "choice",
    priority: 11,
    softOnly: true,
    clueLabel: { bangla: "Style", banglish: "Style", english: "Style" },
    text: {
      bangla: "নামটি কি সাধারণত ডাকনাম, নাকি পুরো ফরমাল নাম?",
      banglish: "নামটি কি সাধারণত ডাকনাম, নাকি পুরো ফরমাল নাম?",
      english: "Is it usually a nickname or a formal name?",
    },
    options: [
      { value: "nick", label: { bangla: "Nickname", banglish: "Nickname", english: "Nickname" } },
      { value: "formal", label: { bangla: "Formal Name", banglish: "Formal Name", english: "Formal Name" } },
      { value: "unsure", label: { bangla: "Not sure", banglish: "Not sure", english: "Not sure" } },
    ],
    matchChoice: (n, v) => {
      if (v === "unsure") return true;
      return v === "nick" ? n.nick : !n.nick;
    },
  },
  {
    id: "has_a",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Has A", banglish: "Has A", english: "Has A" },
    text: { bangla: "ইংরেজি বানানে কি 'A' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'A' অক্ষরটি আছে?", english: "Does the spelling contain 'A'?" },
    test: (n) => cleanEng(n.name).includes("a"),
    skipIf: (s) => s.answers.q_ending === "a",
  },
  {
    id: "has_i",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Has I", banglish: "Has I", english: "Has I" },
    text: { bangla: "ইংরেজি বানানে কি 'I' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'I' অক্ষরটি আছে?", english: "Does the spelling contain 'I'?" },
    test: (n) => cleanEng(n.name).includes("i"),
  },
  {
    id: "has_e",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Has E", banglish: "Has E", english: "Has E" },
    text: { bangla: "ইংরেজি বানানে কি 'E' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'E' অক্ষরটি আছে?", english: "Does the spelling contain 'E'?" },
    test: (n) => cleanEng(n.name).includes("e"),
  },
  {
    id: "has_u",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Has U", banglish: "Has U", english: "Has U" },
    text: { bangla: "ইংরেজি বানানে কি 'U' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'U' অক্ষরটি আছে?", english: "Does the spelling contain 'U'?" },
    test: (n) => cleanEng(n.name).includes("u"),
  },
  {
    id: "has_o",
    kind: "yesno",
    priority: 10,
    clueLabel: { bangla: "Has O", banglish: "Has O", english: "Has O" },
    text: { bangla: "ইংরেজি বানানে কি 'O' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'O' অক্ষরটি আছে?", english: "Does the spelling contain 'O'?" },
    test: (n) => cleanEng(n.name).includes("o"),
  },
  {
    id: "has_r",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has R", banglish: "Has R", english: "Has R" },
    text: { bangla: "ইংরেজি বানানে কি 'R' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'R' অক্ষরটি আছে?", english: "Does the spelling contain 'R'?" },
    test: (n) => cleanEng(n.name).includes("r"),
  },
  {
    id: "has_n",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has N", banglish: "Has N", english: "Has N" },
    text: { bangla: "ইংরেজি বানানে কি 'N' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'N' অক্ষরটি আছে?", english: "Does the spelling contain 'N'?" },
    test: (n) => cleanEng(n.name).includes("n"),
  },
  {
    id: "has_m",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has M", banglish: "Has M", english: "Has M" },
    text: { bangla: "ইংরেজি বানানে কি 'M' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'M' অক্ষরটি আছে?", english: "Does the spelling contain 'M'?" },
    test: (n) => cleanEng(n.name).includes("m"),
  },
  {
    id: "has_s",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has S", banglish: "Has S", english: "Has S" },
    text: { bangla: "ইংরেজি বানানে কি 'S' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'S' অক্ষরটি আছে?", english: "Does the spelling contain 'S'?" },
    test: (n) => cleanEng(n.name).includes("s"),
  },
  {
    id: "has_h",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has H", banglish: "Has H", english: "Has H" },
    text: { bangla: "ইংরেজি বানানে কি 'H' অক্ষরটি আছে? (যেমন: Rahim, Shanto, Fahim)", banglish: "ইংরেজি বানানে কি 'H' অক্ষরটি আছে? (যেমন: Rahim, Shanto, Fahim)", english: "Does the spelling contain 'H'?" },
    test: (n) => cleanEng(n.name).includes("h"),
  },
  {
    id: "has_l",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has L", banglish: "Has L", english: "Has L" },
    text: { bangla: "ইংরেজি বানানে কি 'L' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'L' অক্ষরটি আছে?", english: "Does the spelling contain 'L'?" },
    test: (n) => cleanEng(n.name).includes("l"),
  },
  {
    id: "has_k",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has K", banglish: "Has K", english: "Has K" },
    text: { bangla: "ইংরেজি বানানে কি 'K' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'K' অক্ষরটি আছে?", english: "Does the spelling contain 'K'?" },
    test: (n) => cleanEng(n.name).includes("k"),
  },
  {
    id: "has_t",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has T", banglish: "Has T", english: "Has T" },
    text: { bangla: "ইংরেজি বানানে কি 'T' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'T' অক্ষরটি আছে?", english: "Does the spelling contain 'T'?" },
    test: (n) => cleanEng(n.name).includes("t"),
  },
  {
    id: "has_d",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has D", banglish: "Has D", english: "Has D" },
    text: { bangla: "ইংরেজি বানানে কি 'D' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'D' অক্ষরটি আছে?", english: "Does the spelling contain 'D'?" },
    test: (n) => cleanEng(n.name).includes("d"),
  },
  {
    id: "has_b",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has B", banglish: "Has B", english: "Has B" },
    text: { bangla: "ইংরেজি বানানে কি 'B' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'B' অক্ষরটি আছে?", english: "Does the spelling contain 'B'?" },
    test: (n) => cleanEng(n.name).includes("b"),
  },
  {
    id: "has_j_z",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has J/Z", banglish: "Has J/Z", english: "Has J/Z" },
    text: { bangla: "ইংরেজি বানানে কি 'J' অথবা 'Z' আছে?", banglish: "ইংরেজি বানানে কি 'J' অথবা 'Z' আছে?", english: "Does the spelling contain 'J' or 'Z'?" },
    test: (n) => /[jz]/.test(cleanEng(n.name)),
  },
  {
    id: "has_f_p_v",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has F/P/V", banglish: "Has F/P/V", english: "Has F/P/V" },
    text: { bangla: "ইংরেজি বানানে কি 'F', 'P', অথবা 'V' আছে?", banglish: "ইংরেজি বানানে কি 'F', 'P', অথবা 'V' আছে?", english: "Does the spelling contain 'F', 'P', or 'V'?" },
    test: (n) => /[fpv]/.test(cleanEng(n.name)),
  },
  {
    id: "has_y",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has Y", banglish: "Has Y", english: "Has Y" },
    text: { bangla: "ইংরেজি বানানে কি 'Y' অক্ষরটি আছে?", banglish: "ইংরেজি বানানে কি 'Y' অক্ষরটি আছে?", english: "Does the spelling contain 'Y'?" },
    test: (n) => cleanEng(n.name).includes("y"),
  },
  {
    id: "has_g_c",
    kind: "yesno",
    priority: 12,
    clueLabel: { bangla: "Has G/C", banglish: "Has G/C", english: "Has G/C" },
    text: { bangla: "ইংরেজি বানানে কি 'G' অথবা 'C' আছে?", banglish: "ইংরেজি বানানে কি 'G' অথবা 'C' আছে?", english: "Does the spelling contain 'G' or 'C'?" },
    test: (n) => /[gc]/.test(cleanEng(n.name)),
  },
  {
    id: "has_sh",
    kind: "yesno",
    priority: 13,
    clueLabel: { bangla: "Has SH", banglish: "Has SH", english: "Has SH" },
    text: { bangla: "ইংরেজি বানানে কি একসাথে 'SH' আছে? (যেমন: Ashik, Shanto, Ayesha)", banglish: "ইংরেজি বানানে কি একসাথে 'SH' আছে? (যেমন: Ashik, Shanto, Ayesha)", english: "Does the spelling contain 'SH' together?" },
    test: (n) => cleanEng(n.name).includes("sh"),
    skipIf: (s) => s.answers.has_s === "no" || s.answers.has_h === "no",
  },
  {
    id: "has_kh",
    kind: "yesno",
    priority: 13,
    clueLabel: { bangla: "Has KH", banglish: "Has KH", english: "Has KH" },
    text: { bangla: "ইংরেজি বানানে কি একসাথে 'KH' আছে? (যেমন: Khadija, Khaled)", banglish: "ইংরেজি বানানে কি একসাথে 'KH' আছে? (যেমন: Khadija, Khaled)", english: "Does the spelling contain 'KH' together?" },
    test: (n) => cleanEng(n.name).includes("kh"),
    skipIf: (s) => s.answers.has_k === "no" || s.answers.has_h === "no",
  },
  {
    id: "has_th",
    kind: "yesno",
    priority: 13,
    clueLabel: { bangla: "Has TH", banglish: "Has TH", english: "Has TH" },
    text: { bangla: "ইংরেজি বানানে কি একসাথে 'TH' আছে? (যেমন: Tithi, Sathi, Partha)", banglish: "ইংরেজি বানানে কি একসাথে 'TH' আছে? (যেমন: Tithi, Sathi, Partha)", english: "Does the spelling contain 'TH' together?" },
    test: (n) => cleanEng(n.name).includes("th"),
    skipIf: (s) => s.answers.has_t === "no" || s.answers.has_h === "no",
  },
];

const SINGLE_LETTER_IDS: Record<string, string[]> = {
  has_a: ["a"],
  has_i: ["i"],
  has_e: ["e"],
  has_u: ["u"],
  has_o: ["o"],
  has_r: ["r"],
  has_n: ["n"],
  has_m: ["m"],
  has_s: ["s"],
  has_h: ["h"],
  has_l: ["l"],
  has_k: ["k"],
  has_t: ["t"],
  has_d: ["d"],
  has_b: ["b"],
  has_y: ["y"],
  has_j_z: ["j", "z"],
  has_f_p_v: ["f", "p", "v"],
  has_g_c: ["g", "c"],
};

const YES_NO_LABELS: Record<AnswerValue, Record<Language, string>> = {
  yes: { bangla: "Yes", banglish: "Yes", english: "Yes" },
  probably_yes: { bangla: "Probably", banglish: "Probably", english: "Probably" },
  unknown: { bangla: "Not sure", banglish: "Not sure", english: "Not sure" },
  probably_no: { bangla: "Probably not", banglish: "Probably not", english: "Probably not" },
  no: { bangla: "No", banglish: "No", english: "No" },
};

export function getAnswerLabel(value: AnswerValue, language: Language): string {
  return YES_NO_LABELS[value][language];
}

export function extractHardConstraints(state: EngineState): HardConstraints {
  const ans = state.answers;
  const requiredLetters: string[] = [];
  const forbiddenLetters: string[] = [];
  const requiredLetterGroups: string[] = [];
  const requiredSubstrings: string[] = [];
  const forbiddenSubstrings: string[] = [];

  for (const [qid, letters] of Object.entries(SINGLE_LETTER_IDS)) {
    const val = ans[qid];
    if (val === "yes") {
      if (letters.length === 1) requiredLetters.push(letters[0]);
      else requiredLetterGroups.push(letters.join(""));
    } else if (val === "no") {
      for (const l of letters) forbiddenLetters.push(l);
    }
  }

  if (ans.has_sh === "yes") requiredSubstrings.push("sh");
  if (ans.has_sh === "no") forbiddenSubstrings.push("sh");
  if (ans.has_kh === "yes") requiredSubstrings.push("kh");
  if (ans.has_kh === "no") forbiddenSubstrings.push("kh");
  if (ans.has_th === "yes") requiredSubstrings.push("th");
  if (ans.has_th === "no") forbiddenSubstrings.push("th");

  return {
    gender: ans.q_gender === "m" || ans.q_gender === "f" ? ans.q_gender : "u",
    origin: ans.q_origin && ans.q_origin !== "other" ? ans.q_origin : undefined,
    usageStyle:
      ans.q_usage === "nick" || ans.q_usage === "formal"
        ? ans.q_usage
        : undefined,
    exactLengthBucket: ans.q_exact_len
      ? (ans.q_exact_len as HardConstraints["exactLengthBucket"])
      : undefined,
    vowelCountBucket: ans.q_vowel_count
      ? (ans.q_vowel_count as HardConstraints["vowelCountBucket"])
      : undefined,
    endingType:
      ans.q_ending === "a" ||
      ans.q_ending === "iy" ||
      ans.q_ending === "nmrl" ||
      ans.q_ending === "other"
        ? ans.q_ending
        : undefined,
    lastLetter: ans.dyn_last_letter || undefined,
    secondLastLetter: ans.dyn_second_last_letter || undefined,
    alphaBucket:
      ans.q_alpha_bucket === "a_e" ||
      ans.q_alpha_bucket === "f_j" ||
      ans.q_alpha_bucket === "k_o" ||
      ans.q_alpha_bucket === "p_t" ||
      ans.q_alpha_bucket === "u_z"
        ? ans.q_alpha_bucket
        : undefined,
    firstLetter: ans.dyn_first_letter || undefined,
    secondLetter: ans.dyn_second_letter || undefined,
    thirdLetter: ans.dyn_third_letter || undefined,
    secondIsVowel:
      ans.second_vowel === "yes"
        ? true
        : ans.second_vowel === "no"
          ? false
          : undefined,
    hasRepeatedLetter:
      ans.has_repeated === "yes"
        ? true
        : ans.has_repeated === "no"
          ? false
          : undefined,
    hasDoubleAdjacent:
      ans.has_double_adjacent === "yes"
        ? true
        : ans.has_double_adjacent === "no"
          ? false
          : undefined,
    hasConsecutiveVowels:
      ans.has_consecutive_vowels === "yes"
        ? true
        : ans.has_consecutive_vowels === "no"
          ? false
          : undefined,
    requiredLetters,
    forbiddenLetters,
    requiredLetterGroups,
    requiredSubstrings,
    forbiddenSubstrings,
    eliminatedNames: state.eliminatedNames,
  };
}

/**
 * STRICT objective check across the ENTIRE database (ignores soft category/origin/style tags
 * so NO name from any category or bulk import is ever hidden!).
 */
export function strictlyMatches(
  entry: NameEntry,
  state: EngineState,
  ignoreSoftTags = true
): boolean {
  const lower = cleanEng(entry.name);
  if (state.eliminatedNames.some((e) => cleanEng(e) === lower)) return false;

  for (const [qid, val] of Object.entries(state.answers)) {
    if (!val || val === "unknown" || val === "unsure") continue;

    if (qid === "dyn_first_letter") {
      if (getFirstLetter(entry.name) !== val) return false;
      continue;
    }
    if (qid === "dyn_second_letter") {
      if (getSecondLetter(entry.name) !== val) return false;
      continue;
    }
    if (qid === "dyn_third_letter") {
      if (getThirdLetter(entry.name) !== val) return false;
      continue;
    }
    if (qid === "dyn_last_letter") {
      if (getLastLetter(entry.name) !== val) return false;
      continue;
    }
    if (qid === "dyn_second_last_letter") {
      if (getSecondLastLetter(entry.name) !== val) return false;
      continue;
    }

    const q = QUESTION_BANK.find((item) => item.id === qid);
    if (!q) continue;

    if (q.softOnly && ignoreSoftTags) continue;

    if (q.kind === "choice" && q.matchChoice) {
      if ((qid === "q_origin" && val === "other") || (qid === "q_gender" && val === "u")) {
        continue;
      }
      if (!q.matchChoice(entry, val)) return false;
    } else if (q.kind === "yesno" && q.test) {
      if (val === "yes" && !q.test(entry)) return false;
      if (val === "no" && q.test(entry)) return false;
    }
  }

  return true;
}

export function createInitialEngineState(
  candidates: NameEntry[]
): { candidates: NameEntry[]; state: EngineState } {
  const weights = candidates.map((n) => {
    const popPrior = n.pop === 3 ? 1.4 : n.pop === 2 ? 1.1 : 0.9;
    const customBoost = n.custom ? 1.25 : 1.0;
    return popPrior * customBoost;
  });

  return {
    candidates,
    state: {
      weights,
      askedIds: [],
      answers: {},
      eliminatedNames: [],
      questionCount: 0,
      clues: [],
      inferredGender: "u",
      inferredOrigin: "bangla",
    },
  };
}

interface RankedItem {
  entry: NameEntry;
  weight: number;
  source: "exact" | "variant";
}

function getFullDatabaseStrictPool(
  candidates: NameEntry[],
  state: EngineState,
  allowVariants: boolean
): RankedItem[] {
  const exact: RankedItem[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    const w = state.weights[i] ?? 1;
    // Scan the entire database ignoring soft category/origin/style tags!
    if (w > 0 && strictlyMatches(entry, state, true)) {
      exact.push({ entry, weight: w, source: "exact" });
    }
  }
  if (exact.length > 0 || !allowVariants) {
    return exact.sort((a, b) => b.weight - a.weight);
  }

  // Zero-API alternate spelling variants if exact hits 0
  const seenKeys = new Set<string>(state.eliminatedNames.map((e) => cleanEng(e)));
  const variantMatches: RankedItem[] = [];
  const genderAns = state.answers.q_gender;

  for (let i = 0; i < candidates.length; i++) {
    const base = candidates[i];
    if (genderAns && genderAns !== "u" && base.gender !== "u" && base.gender !== genderAns) {
      continue;
    }
    const variants = generateSpellingVariants(base.name);
    for (const vName of variants) {
      const key = cleanEng(vName);
      if (!key || seenKeys.has(key)) continue;
      const synthetic: NameEntry = {
        ...base,
        name: vName,
        bangla: vName,
        custom: true,
      };
      if (strictlyMatches(synthetic, state, true)) {
        seenKeys.add(key);
        variantMatches.push({
          entry: synthetic,
          weight: (state.weights[i] ?? 1) * 0.9,
          source: "variant",
        });
      }
    }
  }

  return variantMatches.sort((a, b) => b.weight - a.weight);
}

/**
 * Returns ALL unique names across the entire database + all strictly matching
 * user-imported custom names (NO category cutoffs!).
 */
export function collectCandidatesForAI(
  candidates: NameEntry[],
  state: EngineState
): { fullDatabase: string[]; customMatches: string[] } {
  const seenAll = new Set<string>();
  const fullDatabase: string[] = [];
  const customMatches: string[] = [];

  for (const entry of candidates) {
    const key = cleanEng(entry.name);
    if (!key) continue;
    if (!seenAll.has(key)) {
      seenAll.add(key);
      fullDatabase.push(entry.name);
    }
    if (entry.custom && strictlyMatches(entry, state, true)) {
      customMatches.push(entry.name);
    }
  }

  return { fullDatabase, customMatches };
}

function buildGuessMessage(name: string, language: Language): string {
  if (language === "english") {
    return `I'm ready to guess — is the name ${name}?`;
  }
  return `আমার হিসেবে তোমার নামটি মিলে গেছে! নামটি কি ${name}?`;
}

function buildReasoningHint(
  count: number,
  qCount: number,
  totalDb: number,
  language: Language
): string {
  if (qCount <= 1) {
    return language === "english"
      ? `Scanning all ${totalDb.toLocaleString()} names — no category limits.`
      : `Scanning all ${totalDb.toLocaleString()} names across every category.`;
  }
  if (count === 0) {
    return `Ready for AI to scan all ${totalDb.toLocaleString()} names.`;
  }
  return `${count} matches left across all ${totalDb.toLocaleString()} names.`;
}

export function applyChoiceAnswer(
  candidates: NameEntry[],
  state: EngineState,
  questionId: string,
  chosenValue: string,
  chosenLabel: string,
  language: Language
): EngineState {
  const q = QUESTION_BANK.find((item) => item.id === questionId);
  if (!q || !q.matchChoice) return state;

  const isSkip =
    (questionId === "q_origin" && chosenValue === "other") ||
    (questionId === "q_gender" && chosenValue === "u") ||
    chosenValue === "unsure";
  const nextWeights = state.weights.map((w, idx) => {
    if (w <= 0) return 0;
    if (isSkip) return w;
    const match = q.matchChoice!(candidates[idx], chosenValue);
    // Soft questions (q_origin, q_usage) ONLY boost/nudge weights — NEVER eliminate any name!
    if (q.softOnly) {
      return match ? w * 1.45 : w * 0.72;
    }
    return match ? w : 0;
  });

  const nextClues: Clue[] = [...state.clues];
  if (!isSkip || questionId === "q_gender") {
    nextClues.push({
      label: q.clueLabel[language],
      value: chosenLabel,
    });
  }

  let inferredGender = state.inferredGender;
  if (questionId === "q_gender") {
    inferredGender =
      chosenValue === "m" || chosenValue === "f" ? chosenValue : "u";
  }

  let inferredOrigin = state.inferredOrigin;
  if (questionId === "q_origin") {
    if (
      chosenValue === "muslim" ||
      chosenValue === "hindu" ||
      chosenValue === "bangla"
    ) {
      inferredOrigin = chosenValue;
    }
  }

  return {
    ...state,
    weights: nextWeights,
    askedIds: [...state.askedIds, questionId],
    answers: { ...state.answers, [questionId]: chosenValue },
    clues: nextClues.slice(-12),
    inferredGender,
    inferredOrigin,
  };
}

export function applyYesNoAnswer(
  candidates: NameEntry[],
  state: EngineState,
  questionId: string,
  answer: AnswerValue,
  language: Language
): EngineState {
  const q = QUESTION_BANK.find((item) => item.id === questionId);
  if (!q || !q.test) return state;

  const nextWeights = state.weights.map((w, idx) => {
    if (w <= 0) return 0;
    const match = q.test!(candidates[idx]);
    if (answer === "yes") return match ? w : 0;
    if (answer === "no") return match ? 0 : w;
    if (answer === "probably_yes") return match ? w * 1.7 : w * 0.55;
    if (answer === "probably_no") return match ? w * 0.55 : w * 1.7;
    return w;
  });

  const nextClues: Clue[] = [...state.clues];
  if (answer === "yes" || answer === "no") {
    nextClues.push({
      label: q.clueLabel[language],
      value: YES_NO_LABELS[answer][language],
    });
  }

  return {
    ...state,
    weights: nextWeights,
    askedIds: [...state.askedIds, questionId],
    answers: { ...state.answers, [questionId]: answer },
    clues: nextClues.slice(-12),
  };
}

export type DynamicLetterQuestionId =
  | "dyn_first_letter"
  | "dyn_second_letter"
  | "dyn_third_letter"
  | "dyn_last_letter"
  | "dyn_second_last_letter";

function getDynamicLetterValue(
  name: string,
  questionId: DynamicLetterQuestionId
): string {
  if (questionId === "dyn_first_letter") return getFirstLetter(name);
  if (questionId === "dyn_second_letter") return getSecondLetter(name);
  if (questionId === "dyn_third_letter") return getThirdLetter(name);
  if (questionId === "dyn_last_letter") return getLastLetter(name);
  return getSecondLastLetter(name);
}

export function applyDynamicLetterAnswer(
  candidates: NameEntry[],
  state: EngineState,
  questionId: DynamicLetterQuestionId,
  letter: string
): EngineState {
  const upper = letter.toUpperCase();
  const label =
    questionId === "dyn_first_letter"
      ? "First letter"
      : questionId === "dyn_second_letter"
        ? "2nd letter"
        : questionId === "dyn_third_letter"
          ? "3rd letter"
          : questionId === "dyn_last_letter"
            ? "Last letter"
            : "2nd-last letter";

  const nextWeights = state.weights.map((w, idx) => {
    if (w <= 0) return 0;
    const ch = getDynamicLetterValue(candidates[idx].name, questionId);
    return ch === upper ? w : 0;
  });

  return {
    ...state,
    weights: nextWeights,
    askedIds: [...state.askedIds, questionId],
    answers: { ...state.answers, [questionId]: upper },
    clues: [...state.clues, { label, value: upper }].slice(-12),
  };
}

// Backwards-compatible alias
export function applyDynamicFirstLetter(
  candidates: NameEntry[],
  state: EngineState,
  letter: string
): EngineState {
  return applyDynamicLetterAnswer(candidates, state, "dyn_first_letter", letter);
}

export function eliminateCandidate(
  candidates: NameEntry[],
  state: EngineState,
  guessedName: string
): EngineState {
  const lower = cleanEng(guessedName);
  const nextWeights = state.weights.map((w, idx) =>
    cleanEng(candidates[idx].name) === lower ? 0 : w
  );
  const nextEliminated = state.eliminatedNames.some(
    (e) => cleanEng(e) === lower
  )
    ? state.eliminatedNames
    : [...state.eliminatedNames, guessedName];

  return {
    ...state,
    weights: nextWeights,
    eliminatedNames: nextEliminated,
  };
}

function buildDynamicLetterChoice(
  ranked: RankedItem[],
  state: EngineState,
  totalDb: number,
  language: Language,
  questionId: DynamicLetterQuestionId
): EngineDecision | null {
  if (state.askedIds.includes(questionId)) return null;

  // Ensure every candidate actually has this letter position before asking
  if (
    questionId === "dyn_third_letter" &&
    ranked.some((item) => cleanEng(item.entry.name).length < 3)
  ) {
    return null;
  }
  if (
    questionId === "dyn_second_last_letter" &&
    ranked.some((item) => cleanEng(item.entry.name).length < 3)
  ) {
    return null;
  }

  const letters = Array.from(
    new Set(ranked.map((item) => getDynamicLetterValue(item.entry.name, questionId)))
  )
    .filter(Boolean)
    .sort();

  if (letters.length < 2 || letters.length > 7) return null;

  const messageMap: Record<DynamicLetterQuestionId, { en: string; bn: string }> = {
    dyn_first_letter: {
      en: "Which exact letter does the English spelling start with?",
      bn: "ইংরেজি বানানে নামটি ঠিক কোন অক্ষর দিয়ে শুরু হয়?",
    },
    dyn_second_letter: {
      en: "Which exact letter is the 2nd letter in the English spelling?",
      bn: "ইংরেজি বানানে নামটির ঠিক ২য় অক্ষরটি কোনটি?",
    },
    dyn_third_letter: {
      en: "Which exact letter is the 3rd letter in the English spelling?",
      bn: "ইংরেজি বানানে নামটির ঠিক ৩য় অক্ষরটি কোনটি?",
    },
    dyn_last_letter: {
      en: "Which exact letter does the English spelling end with?",
      bn: "ইংরেজি বানানে নামটি ঠিক কোন অক্ষর দিয়ে শেষ হয়?",
    },
    dyn_second_last_letter: {
      en: "Which exact letter comes right BEFORE the last letter?",
      bn: "ইংরেজি বানানে শেষ অক্ষরের ঠিক আগের অক্ষরটি কোনটি?",
    },
  };

  return {
    action: "ask",
    kind: "choice",
    mood: "thinking",
    questionId,
    message:
      language === "english"
        ? messageMap[questionId].en
        : messageMap[questionId].bn,
    options: letters.map((ch) => ({
      value: ch,
      label: { bangla: ch, banglish: ch, english: ch },
    })),
    confidence: 82,
    remainingLikelyCount: ranked.length,
    reasoningHint: buildReasoningHint(ranked.length, state.questionCount, totalDb, language),
  };
}

function buildBucketFirstLetterQuestion(
  state: EngineState,
  totalDb: number,
  language: Language
): EngineDecision | null {
  const bucket = state.answers.q_alpha_bucket;
  if (!bucket || state.askedIds.includes("dyn_first_letter")) return null;

  const map: Record<string, string[]> = {
    a_e: ["A", "B", "C", "D", "E"],
    f_j: ["F", "G", "H", "I", "J"],
    k_o: ["K", "L", "M", "N", "O"],
    p_t: ["P", "Q", "R", "S", "T"],
    u_z: ["U", "V", "W", "X", "Y", "Z"],
  };
  const letters = map[bucket];
  if (!letters) return null;

  return {
    action: "ask",
    kind: "choice",
    mood: "thinking",
    questionId: "dyn_first_letter",
    message:
      language === "english"
        ? "Which exact letter does the English spelling start with?"
        : "ইংরেজি বানানে নামটি ঠিক কোন অক্ষর দিয়ে শুরু হয়?",
    options: letters.map((ch) => ({
      value: ch,
      label: { bangla: ch, banglish: ch, english: ch },
    })),
    confidence: 68,
    remainingLikelyCount: 0,
    reasoningHint: buildReasoningHint(0, state.questionCount, totalDb, language),
  };
}

export function chooseNextStep(
  candidates: NameEntry[],
  state: EngineState,
  language: Language
): EngineDecision {
  const totalDb = candidates.length;
  const coreDone = [
    "q_gender",
    "q_alpha_bucket",
    "q_exact_len",
    "q_ending",
  ].every((id) => state.askedIds.includes(id));

  const ranked = getFullDatabaseStrictPool(candidates, state, coreDone);
  const exactCount = ranked.length;

  // Step 1: Ask the 4 ultra-strong universal opening questions (NO category filtering!)
  for (const fixedId of [
    "q_gender",
    "q_alpha_bucket",
    "q_exact_len",
    "q_ending",
  ]) {
    if (!state.askedIds.includes(fixedId)) {
      const q = QUESTION_BANK.find((item) => item.id === fixedId)!;
      return {
        action: "ask",
        kind: "choice",
        mood: state.askedIds.length === 0 ? "idle" : "thinking",
        questionId: q.id,
        message: q.text[language],
        options: q.options,
        confidence: Math.min(48, state.askedIds.length * 10 + 8),
        remainingLikelyCount: exactCount,
        reasoningHint: buildReasoningHint(exactCount, state.questionCount, totalDb, language),
      };
    }
  }

  // Step 2: Immediately ask exact FIRST letter right after alpha bucket!
  if (!state.askedIds.includes("dyn_first_letter")) {
    const dynFirst =
      buildDynamicLetterChoice(ranked, state, totalDb, language, "dyn_first_letter") ||
      buildBucketFirstLetterQuestion(state, totalDb, language);
    if (dynFirst) return dynFirst;
  }

  // Step 3: If 0 local matches remain, call AI to inspect the ENTIRE database + outside names!
  if (exactCount === 0) {
    return {
      action: "ready_for_ai",
      kind: "yesno",
      mood: "thinking",
      message:
        language === "english"
          ? `Checking all answers across all ${totalDb.toLocaleString()} names...`
          : `সব উত্তর মিলিয়ে পুরো ${totalDb.toLocaleString()} নামের ডাটাবেস চেক করছি...`,
      confidence: 72,
      remainingLikelyCount: 0,
      reasoningHint: buildReasoningHint(0, state.questionCount, totalDb, language),
    };
  }

  const top = ranked[0];
  const confidence = Math.min(
    99,
    Math.max(45, Math.round((1 / Math.max(1, exactCount)) * 100 + (exactCount <= 4 ? 25 : 0)))
  );

  // Unique 100% exact match across the entire DB -> guess immediately (0ms)!
  if (exactCount === 1) {
    return {
      action: "guess",
      kind: "yesno",
      mood: "guessing",
      guessedName: top.entry.name,
      guessedBangla: top.entry.bangla,
      message: buildGuessMessage(top.entry.name, language),
      confidence: Math.max(confidence, 86),
      remainingLikelyCount: 1,
      reasoningHint: buildReasoningHint(1, state.questionCount, totalDb, language),
    };
  }

  // Step 4: Ask razor-sharp exact position letters (2nd, last, 3rd, 2nd-last)
  // before spending any heart!
  const maxQuestions = exactCount >= 3 ? 14 : 11;
  if (exactCount >= 2 && exactCount <= 40 && state.askedIds.length < maxQuestions) {
    const dynSecond = buildDynamicLetterChoice(
      ranked,
      state,
      totalDb,
      language,
      "dyn_second_letter"
    );
    if (dynSecond) return dynSecond;

    if (state.answers.q_ending !== "a") {
      const dynLast = buildDynamicLetterChoice(
        ranked,
        state,
        totalDb,
        language,
        "dyn_last_letter"
      );
      if (dynLast) return dynLast;
    }

    const dynThird = buildDynamicLetterChoice(
      ranked,
      state,
      totalDb,
      language,
      "dyn_third_letter"
    );
    if (dynThird) return dynThird;

    const dynSecondLast = buildDynamicLetterChoice(
      ranked,
      state,
      totalDb,
      language,
      "dyn_second_last_letter"
    );
    if (dynSecondLast) return dynSecondLast;
  }

  // Step 5: Pick exact Shannon-entropy optimal question (multi-bucket vowel count + sharp yes/no!)
  const remaining = QUESTION_BANK.filter(
    (q) =>
      !state.askedIds.includes(q.id) &&
      !(q.skipIf && q.skipIf(state)) &&
      (q.kind === "yesno" || q.id === "q_vowel_count" || q.softOnly)
  );

  let bestQ: QuestionDef | null = null;
  let bestScore = -1;
  const poolWeight = ranked.reduce((acc, item) => acc + item.weight, 0) || 1;

  for (const q of remaining) {
    if (q.kind === "choice" && q.id === "q_vowel_count" && q.options && q.matchChoice) {
      let entropy = 0;
      let nonEmptyBuckets = 0;
      for (const opt of q.options) {
        let bw = 0;
        for (const item of ranked) {
          if (q.matchChoice(item.entry, opt.value)) bw += item.weight;
        }
        const p = bw / poolWeight;
        if (p > 0.01) {
          nonEmptyBuckets++;
          entropy -= p * Math.log2(p);
        }
      }
      if (nonEmptyBuckets >= 2) {
        const score = entropy * 1.1; // Multi-bucket question delivers >1 bit per click!
        if (score > bestScore) {
          bestScore = score;
          bestQ = q;
        }
      }
    } else if (q.kind === "yesno" && q.test) {
      let yesWeight = 0;
      for (const item of ranked) {
        if (q.test(item.entry)) yesWeight += item.weight;
      }
      const pYes = yesWeight / poolWeight;
      if (pYes <= 0.02 || pYes >= 0.98) continue;
      const pNo = 1 - pYes;
      const entropy = -(pYes * Math.log2(pYes) + pNo * Math.log2(pNo));
      const boost = q.priority <= 9 ? 1.15 : 1.0;
      const score = entropy * boost;
      if (score > bestScore) {
        bestScore = score;
        bestQ = q;
      }
    } else if (q.softOnly && exactCount >= 4 && exactCount <= 30 && state.askedIds.length >= 7) {
      const score = 0.55;
      if (score > bestScore) {
        bestScore = score;
        bestQ = q;
      }
    }
  }

  // Step 6: After strong questions are done, send the ENTIRE database + ALL answers to Gemini ONCE!
  if (!bestQ || state.askedIds.length >= maxQuestions) {
    return {
      action: "ready_for_ai",
      kind: "yesno",
      mood: "thinking",
      message:
        language === "english"
          ? `Checking all ${totalDb.toLocaleString()} names in the database with AI...`
          : `সব উত্তর নিয়ে পুরো ${totalDb.toLocaleString()} নামের ডাটাবেস চেক করছি...`,
      confidence: Math.max(confidence, 78),
      remainingLikelyCount: exactCount,
      reasoningHint: buildReasoningHint(exactCount, state.questionCount, totalDb, language),
    };
  }

  if (bestQ.kind === "choice") {
    return {
      action: "ask",
      kind: "choice",
      mood: "thinking",
      questionId: bestQ.id,
      message: bestQ.text[language],
      options: bestQ.options,
      confidence,
      remainingLikelyCount: exactCount,
      reasoningHint: buildReasoningHint(exactCount, state.questionCount, totalDb, language),
    };
  }

  return {
    action: "ask",
    kind: "yesno",
    mood: state.questionCount % 3 === 0 ? "idle" : "thinking",
    questionId: bestQ.id,
    message: bestQ.text[language],
    confidence,
    remainingLikelyCount: exactCount,
    reasoningHint: buildReasoningHint(exactCount, state.questionCount, totalDb, language),
  };
}
