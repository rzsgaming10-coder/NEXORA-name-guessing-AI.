import { FormEvent, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Plus, Search, Sparkles, Upload } from "lucide-react";
import { BUILT_IN_BD_NAMES, NameEntry, inferNameTraits } from "../data/bdNamesIndex";
import { UIStrings } from "../lib/i18n";

interface NameDatabaseViewProps {
  copy: UIStrings;
  names: NameEntry[];
  onBack: () => void;
  onAddName: (entry: NameEntry) => void;
  onBulkAddNames: (entries: NameEntry[]) => number;
  onUpdateCustomNames: (entries: NameEntry[]) => number;
}

const BUILT_IN_LOOKUP = new Map<
  string,
  { gender: "m" | "f" | "u"; origin: NameEntry["origin"] }
>();
for (const entry of BUILT_IN_BD_NAMES) {
  const k = entry.name.trim().toLowerCase().replace(/[^a-z]/g, "");
  if (k && !BUILT_IN_LOOKUP.has(k)) {
    BUILT_IN_LOOKUP.set(k, { gender: entry.gender, origin: entry.origin });
  }
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function classifyNamesWithAI(
  rawNames: string[]
): Promise<Array<{ name: string; gender: "m" | "f" | "u"; origin: NameEntry["origin"] }>> {
  const results: Array<{
    name: string;
    gender: "m" | "f" | "u";
    origin: NameEntry["origin"];
  }> = [];
  const unknownNames: string[] = [];

  // Reuse verified gender & origin already present in our built-in 2,115+ database
  // so we never waste Gemini API quota re-classifying known names!
  for (const nm of rawNames) {
    const k = nm.trim().toLowerCase().replace(/[^a-z]/g, "");
    const known = BUILT_IN_LOOKUP.get(k);
    if (known) {
      results.push({ name: nm, gender: known.gender, origin: known.origin });
    } else {
      unknownNames.push(nm);
    }
  }

  const CHUNK_SIZE = 180;
  for (let i = 0; i < unknownNames.length; i += CHUNK_SIZE) {
    if (i > 0) await waitMs(1000); // Stay safely under Free Tier RPM limits
    const chunk = unknownNames.slice(i, i + CHUNK_SIZE);
    const res = await fetch("/api/nexora/classify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names: chunk }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || "AI auto-detection failed.");
    }
    if (Array.isArray(data?.items)) {
      results.push(...data.items);
    }
  }

  return results;
}

export function NameDatabaseView({
  copy,
  names,
  onBack,
  onAddName,
  onBulkAddNames,
  onUpdateCustomNames,
}: NameDatabaseViewProps) {
  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState<"all" | "m" | "f" | "u">("all");
  const [newName, setNewName] = useState("");
  const [newGender, setNewGender] = useState<"m" | "f" | "u">("m");
  const [newOrigin, setNewOrigin] = useState<NameEntry["origin"]>("muslim");
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [autoDetect, setAutoDetect] = useState(true);
  const [bulkGender, setBulkGender] = useState<"m" | "f" | "u">("u");
  const [bulkOrigin, setBulkOrigin] = useState<NameEntry["origin"]>("bangla");
  const [isClassifying, setIsClassifying] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const unlabeledCustomNames = useMemo(
    () => names.filter((n) => n.custom && n.gender === "u"),
    [names]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return names.filter((n) => {
      if (genderFilter !== "all" && n.gender !== genderFilter) return false;
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) || n.bangla.toLowerCase().includes(q)
      );
    });
  }, [names, query, genderFilter]);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddName(inferNameTraits(trimmed, newGender, newOrigin));
    setNewName("");
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setBulkNotice(null);
    setBulkError(null);

    const tokens = bulkText
      .split(/[\n,;|\t]+/)
      .map((part) => part.replace(/[^a-zA-Z\s'-]/g, " ").trim())
      .map((part) => part.split(/\s+/)[0] || "")
      .filter((tok) => tok.length >= 2 && tok.length <= 24);

    const uniqueRaw = Array.from(
      new Map(tokens.map((t) => [t.toLowerCase(), t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()])).values()
    );

    if (uniqueRaw.length === 0) {
      setBulkError("No valid English names found in pasted text.");
      return;
    }

    if (!autoDetect) {
      const entries = uniqueRaw.map((nm) =>
        inferNameTraits(nm, bulkGender, bulkOrigin)
      );
      const added = onBulkAddNames(entries);
      setBulkNotice(
        added > 0
          ? `Added ${added} new name${added === 1 ? "" : "s"} to NEXORA.`
          : "All pasted names are already saved in NEXORA."
      );
      if (added > 0) setBulkText("");
      return;
    }

    setIsClassifying(true);
    try {
      const classified = await classifyNamesWithAI(uniqueRaw);
      const entries = classified.map((item) =>
        inferNameTraits(item.name, item.gender, item.origin)
      );
      const added = onBulkAddNames(entries);
      setBulkNotice(
        added > 0
          ? `Auto-detected gender & origin and added ${added} new name${added === 1 ? "" : "s"}!`
          : "All pasted names are already saved — gender & origin checked."
      );
      if (added > 0) setBulkText("");
    } catch (err) {
      setBulkError(
        err instanceof Error
          ? err.message
          : "Could not auto-detect names right now."
      );
    } finally {
      setIsClassifying(false);
    }
  };

  const handleClassifyExistingUnlabeled = async () => {
    if (unlabeledCustomNames.length === 0 || isClassifying) return;
    setBulkNotice(null);
    setBulkError(null);
    setShowBulk(true);
    setIsClassifying(true);
    try {
      const targetNames = unlabeledCustomNames.map((n) => n.name).slice(0, 360);
      const classified = await classifyNamesWithAI(targetNames);
      const updates = classified.map((item) =>
        inferNameTraits(item.name, item.gender, item.origin)
      );
      const changed = onUpdateCustomNames(updates);
      setBulkNotice(
        `AI auto-detected gender & origin for ${changed} saved imported name${changed === 1 ? "" : "s"}!`
      );
    } catch (err) {
      setBulkError(
        err instanceof Error
          ? err.message
          : "Could not auto-detect saved names right now."
      );
    } finally {
      setIsClassifying(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-600 cursor-pointer transition-colors hover:border-slate-300 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            aria-label={copy.navHome}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {copy.databaseTitle}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {names.length.toLocaleString()} {copy.namesCountLabel} ·{" "}
              {copy.databaseSubtitle}
            </p>
          </div>
        </div>

        {unlabeledCustomNames.length > 0 && (
          <button
            type="button"
            onClick={handleClassifyExistingUnlabeled}
            disabled={isClassifying}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-xs font-semibold text-amber-950 cursor-pointer transition-colors hover:bg-amber-100 disabled:opacity-50"
          >
            {isClassifying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span>
              Auto-Detect {unlabeledCustomNames.length} Imported Name
              {unlabeledCustomNames.length === 1 ? "" : "s"}
            </span>
          </button>
        )}
      </div>

      {/* Add new custom name */}
      <form
        onSubmit={handleAdd}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <p className="text-sm font-semibold text-slate-900">
          {copy.addNameTitle}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={copy.addNamePlaceholder}
            maxLength={50}
            className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          <select
            value={newGender}
            onChange={(e) => setNewGender(e.target.value as "m" | "f" | "u")}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
          >
            <option value="m">Male</option>
            <option value="f">Female</option>
            <option value="u">Unisex</option>
          </select>
          <select
            value={newOrigin}
            onChange={(e) =>
              setNewOrigin(e.target.value as NameEntry["origin"])
            }
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
          >
            <option value="muslim">Muslim / Arabic</option>
            <option value="hindu">Hindu / Sanskrit</option>
            <option value="bangla">Bangla</option>
            <option value="indigenous">Indigenous</option>
            <option value="modern">Modern</option>
          </select>
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            <span>{copy.addNameButton}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowBulk((prev) => !prev);
              setBulkNotice(null);
              setBulkError(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>{showBulk ? "Close Bulk Import" : "Bulk Import List"}</span>
          </button>
        </div>
      </form>

      {showBulk && (
        <form
          onSubmit={handleBulkImport}
          className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/50 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              Bulk Import from Forebears or Any List
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={autoDetect}
                onChange={(e) => setAutoDetect(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <span>Auto-detect Male / Female & Origin with AI</span>
            </label>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Paste names copied from{" "}
            <span className="font-medium text-slate-800">
              forebears.io/bangladesh/forenames
            </span>{" "}
            (one per line, comma-separated, or full rows). With AI Auto-Detect
            enabled, every name automatically gets the right gender and origin!
          </p>
          <textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            rows={4}
            placeholder={"Mohammad\nSharmin\nJannatul\nAbdul\nFatema"}
            className="mt-3 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {!autoDetect && (
              <>
                <select
                  value={bulkGender}
                  onChange={(e) =>
                    setBulkGender(e.target.value as "m" | "f" | "u")
                  }
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="u">Unisex / Mixed</option>
                  <option value="m">Male</option>
                  <option value="f">Female</option>
                </select>
                <select
                  value={bulkOrigin}
                  onChange={(e) =>
                    setBulkOrigin(e.target.value as NameEntry["origin"])
                  }
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="bangla">Bangla / Mixed</option>
                  <option value="muslim">Muslim / Arabic</option>
                  <option value="hindu">Hindu / Sanskrit</option>
                  <option value="modern">Modern</option>
                </select>
              </>
            )}
            <button
              type="submit"
              disabled={!bulkText.trim() || isClassifying}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-amber-400 disabled:opacity-45"
            >
              {isClassifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>
                {isClassifying ? "Detecting & Saving..." : "Import Names"}
              </span>
            </button>
            {bulkNotice && (
              <span className="text-xs font-medium text-emerald-800">
                {bulkNotice}
              </span>
            )}
            {bulkError && (
              <span className="text-xs font-medium text-rose-700">
                {bulkError}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Search + Filters */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              ["all", copy.filterAll],
              ["m", copy.filterMale],
              ["f", copy.filterFemale],
              ["u", copy.filterUnisex],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setGenderFilter(val)}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold cursor-pointer transition-colors ${
                genderFilter === val
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Results grid */}
      <p className="mt-4 text-xs text-slate-500 tabular-nums">
        {copy.showingLabel} {Math.min(filtered.length, 150)} {copy.ofLabel}{" "}
        {filtered.length}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {filtered.slice(0, 150).map((item) => (
          <div
            key={`${item.name}-${item.gender}`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3"
          >
            <p className="truncate font-medium text-slate-900">{item.name}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500 capitalize">
              {item.gender === "m" ? "Boy" : item.gender === "f" ? "Girl" : "Unisex"}{" "}
              · {item.origin}
              {item.custom ? " · Saved" : ""}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
