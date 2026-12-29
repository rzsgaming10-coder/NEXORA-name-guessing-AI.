/**
 * Deterministic ZERO-API Bangladeshi English-spelling variant generator.
 * Converts common Romanization differences (e.g. Sakib <-> Shakib,
 * Farjana <-> Farzana, Sadia <-> Sadiya, Arnob <-> Arnab, Tarek <-> Tariq,
 * Sohel <-> Shohel, Zayed <-> Jayed) so exact spelling checks still match
 * even if the user spells a known name slightly differently!
 */

const SUB_RULES: Array<[RegExp, string]> = [
  [/sh/g, "s"],
  [/s(?!h)/g, "sh"],
  [/z/g, "j"],
  [/j/g, "z"],
  [/ph/g, "f"],
  [/f/g, "ph"],
  [/ee/g, "i"],
  [/i(?!e)/g, "ee"],
  [/oo/g, "u"],
  [/u(?!o)/g, "oo"],
  [/iya/g, "ia"],
  [/ia/g, "iya"],
  [/eya/g, "ea"],
  [/q/g, "k"],
  [/k(?!h)/g, "q"],
  [/kh/g, "k"],
  [/v/g, "bh"],
  [/bh/g, "v"],
  [/o$/g, "a"],
  [/a$/g, "o"],
  [/y$/g, "i"],
  [/i$/g, "y"],
  [/ob$/g, "ab"],
  [/ab$/g, "ob"],
  [/on$/g, "an"],
  [/an$/g, "on"],
  [/el$/g, "il"],
  [/ek$/g, "iq"],
  [/iq$/g, "ek"],
  [/ed$/g, "id"],
  [/id$/g, "ed"],
];

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

export function generateSpellingVariants(rawName: string): string[] {
  const lower = rawName.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (lower.length < 2 || lower.length > 18) return [];

  const results = new Set<string>();
  // 1-step variants
  for (const [pattern, replacement] of SUB_RULES) {
    if (pattern.test(lower)) {
      pattern.lastIndex = 0;
      const v = lower.replace(pattern, replacement);
      if (v !== lower && v.length >= 2 && v.length <= 20) {
        results.add(v);
      }
    }
    pattern.lastIndex = 0;
  }

  // Targeted common double-letter / vowel Bangladeshi endings
  if (lower.endsWith("a")) {
    results.add(`${lower}h`);
  } else if (lower.endsWith("ah")) {
    results.add(lower.slice(0, -1));
  }
  if (lower.includes("ai")) {
    results.add(lower.replace("ai", "ay"));
    results.add(lower.replace("ai", "ae"));
  }
  if (lower.includes("ay")) {
    results.add(lower.replace("ay", "ai"));
  }
  if (lower.includes("ow")) {
    results.add(lower.replace("ow", "o"));
  }
  if (lower.includes("ou")) {
    results.add(lower.replace("ou", "u"));
    results.add(lower.replace("ou", "o"));
  }
  if (lower.includes("eh")) {
    results.add(lower.replace("eh", "e"));
  }

  // Cap per name to stay instantaneous
  return Array.from(results)
    .slice(0, 12)
    .map(capitalize);
}
